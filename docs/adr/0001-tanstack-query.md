# 1. TanStack Query for shared server state

Date: 2026-12-02. Issue: #160.

## Context

The frontend loaded data through `lib/useAsync.ts`, a small hook added while the app was being scaffolded. It handles races and keep-previous-data well, but every call has its own copy of the data. App settings were fetched in 8 places, modules and years in 5 each. A save in one place left the other copies stale, so components passed `onChanged` / `onYearsChanged` / `onFinished` callbacks down just to tell distant components to refetch.

## Decision

Use `@tanstack/react-query` for server state, with one `QueryClient` in `lib/queries.ts`.

- Shared resources get a hook and a key there. Writes either put the response in the cache (`saveAppSettings`) or invalidate the key (`invalidateModules`, `invalidateYears`) instead of passing refetch callbacks around.
- Defaults fit a local, single-user app: refetch on mount (`staleTime: 0`) because summaries like module grades change with writes elsewhere; no refetch on window focus or reconnect, which could reset an in-progress draft; no retries, because a failure means the local backend is down.
- Every query returns the app's own `AsyncState` shape (`data | null`, `loading`, `error`, `refetch`), not `useQuery`'s result. The Overview and module contexts, the dashboard previews' sample data and `lib/years.ts` pass it around, and its rules (`loading` = nothing to show yet, `refetch` resolves once rendered) are what the pages were written against. `useQuery`'s fuller result stays one call away if a reader needs it.
- Queries other than app settings, modules and years are dropped once nothing shows them (`gcTime: 0`). Pages seed drafts (notes, titles) from what they load when they mount, so showing a cached copy first could let an outdated draft be saved over newer content. The gain from cross-page caching is small for a local backend; the risk isn't.

## Consequences

- One source of truth per resource; saving settings, years or modules updates every reader, including ones that never refetched before (theme, the AI-enabled flag).
- Contributors get a library they likely already know, with its docs and devtools.
- Adds a dependency (~13 kB gzipped).
- Readers on screen together share requests and results, and refresh callbacks (`onChanged`, `onCalendarChanged`, `onLecturesChanged`, …) give way to invalidating keys.
- `useAsync` is gone; every fetch needs a key in `queryKeys`.
