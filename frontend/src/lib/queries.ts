import { keepPreviousData, QueryClient, useQuery, type QueryKey } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'

import {
  getAppSettings,
  listModules,
  listYears,
  updateAppSettings,
  type AppSettings,
  type AppSettingsUpdate,
} from '@/lib/api'

/**
 * The app's one query cache (#160). Data read in several places (app settings, modules, years) lives here, so a
 * save in one place updates every reader. Each mount still refetches (`staleTime: 0`), but shows the cached data
 * meanwhile, since summaries like a module's grade change with writes elsewhere.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Not on focus or reconnect: a local single-user app, and a refetch mid-edit could reset a draft.
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      // The backend is local: a failure means it's down, so show the offline state straight away.
      retry: false,
    },
  },
})

export const queryKeys = {
  // Kept between pages (see `useCachedQuery`).
  appSettings: ['appSettings'],
  modules: ['modules'],
  years: ['years'],
  // Kept only while shown (see `useApiQuery`). Each starts with its resource, so invalidating e.g. `['calendar']`
  // reaches every range.
  module: (id: number) => ['module', id],
  assignment: (id: number) => ['assignment', id],
  assignments: ['assignments'],
  upcomingAssignments: (limit: number, yearId: number | null | undefined) => ['assignments', 'upcoming', limit, yearId ?? null],
  submodule: (id: number) => ['submodule', id],
  submodulesIndex: ['submodules', 'index'],
  submoduleAISource: (id: number, rawPdfIds: number[]) => ['submodule', id, 'aiSource', rawPdfIds],
  extractedText: (attachmentId: number) => ['attachment', attachmentId, 'extractedText'],
  weakestTopics: (filter: { limit?: number; moduleId?: number; submoduleIds?: number[] }) => ['weakestTopics', filter],
  flashcards: (filter: { moduleId?: number; submoduleId?: number }) => ['flashcards', 'list', filter],
  dueFlashcards: (scope: { moduleId?: number; submoduleId?: number; submoduleIds?: number[]; noTopic?: boolean }) => ['flashcards', 'due', scope],
  flashcardReviews: (id: number, lastReviewedAt: string | null) => ['flashcards', 'reviews', id, lastReviewedAt],
  activity: (filter: { start: string; end: string; moduleId?: number }) => ['activity', filter],
  lectures: (moduleId: number) => ['lectures', moduleId],
  /** `window` names a range that's computed when fetched (e.g. the Now widget's), so it can't be in the key. */
  calendar: (range: { start: Date; end: Date } | { window: string }) => ['calendar', range],
  personalEvents: ['calendar', 'personalEvents'],
  calendarFeeds: ['calendar', 'feeds'],
  feedSeries: (feedId: number) => ['calendar', 'feeds', feedId, 'series'],
  allFeedSeries: (moduleCode: string | null) => ['calendar', 'feeds', 'series', moduleCode],
  revisionSessions: (filter: { assignmentId?: number; moduleId?: number; start?: Date; end?: Date }) => [
    'revisionSessions',
    filter,
  ],
  /** The Overview's Revision today: its range is computed when fetched. */
  todaysRevisionSessions: ['revisionSessions', 'today'],
  revisionSession: (id: number) => ['revisionSessions', 'one', id],
  revisionPlanStatus: (assignmentId: number) => ['revisionSessions', 'planStatus', assignmentId],
  quickTodos: (filter: { moduleId?: number }) => ['quickTodos', filter],
  quickNote: ['quickNote'],
  aiModels: ['aiModels'],
  dataLocation: ['backups', 'location'],
  savedBackups: ['backups', 'saved'],
} as const satisfies Record<string, QueryKey | ((...args: never[]) => QueryKey)>

/**
 * A dashboard widget's preview (`useSampleData`) resolves sample data, not the API's: its own key, so the two never
 * share a cache entry.
 */
export function withSample(sample: unknown, queryKey: QueryKey): QueryKey {
  return sample ? ['sample', ...queryKey] : queryKey
}

/**
 * What every query returns: `data` is null until something has loaded, `loading` means "nothing to show yet" (so
 * gating a skeleton on it only blanks a first load), and a failed refresh sets `error` but keeps `data`.
 */
export interface AsyncState<T> {
  data: T | null
  error: Error | null
  /** True only while a fetch is in flight and there's no data to show yet. */
  loading: boolean
  /**
   * Refetches, keeping the current data until the response arrives. Every reader of the same key updates. Stable
   * identity across renders; resolves (never rejects) once the fetch settles.
   */
  refetch: () => Promise<void>
}

export interface ApiQueryOptions {
  /**
   * When the key changes, keep showing the previous data (with `loading` false) until the new response arrives,
   * instead of resetting to null. For paging through the same kind of resource, e.g. calendar months.
   */
  keepPreviousData?: boolean
  /** False to not fetch yet (`data` stays null and `loading` false), e.g. until a choice is made. */
  enabled?: boolean
}

function useAsyncState<T>(
  queryKey: QueryKey,
  queryFn: () => Promise<T>,
  { keepPreviousData: keep = false, enabled = true }: ApiQueryOptions,
  gcTime: number | undefined,
): AsyncState<T> {
  const query = useQuery({
    queryKey,
    queryFn,
    enabled,
    gcTime,
    placeholderData: keep ? keepPreviousData : undefined,
  })
  const { refetch: run } = query

  // `refetch` resolves once its result is on screen, not just in the cache (which delivers to React a tick later),
  // so a caller can rely on the new data, e.g. an upload's embed showing straight away. Waiters are released by the
  // render that shows their result, or a newer one. Their data is matched by identity, not only `dataUpdatedAt`:
  // that's in milliseconds, so a refetch landing in the same millisecond as the data on screen would look shown
  // already.
  type Shown = { data: unknown; dataUpdatedAt: number; errorUpdateCount: number; mounted: boolean }
  const shown = useRef<Shown>({
    data: query.data,
    dataUpdatedAt: query.dataUpdatedAt,
    errorUpdateCount: query.errorUpdateCount,
    mounted: true,
  })
  const waiters = useRef<{ data: unknown; dataUpdatedAt: number; errorUpdateCount: number; release: () => void }[]>([])
  const releaseShown = useCallback(() => {
    const { data, dataUpdatedAt, errorUpdateCount, mounted } = shown.current
    waiters.current = waiters.current.filter((w) => {
      const dataShown = data === w.data || dataUpdatedAt > w.dataUpdatedAt
      const ready = !mounted || (dataShown && errorUpdateCount >= w.errorUpdateCount)
      if (ready) w.release()
      return !ready
    })
  }, [])
  useEffect(() => {
    shown.current = {
      ...shown.current,
      data: query.data,
      dataUpdatedAt: query.dataUpdatedAt,
      errorUpdateCount: query.errorUpdateCount,
    }
    releaseShown()
  })
  useEffect(() => {
    shown.current.mounted = true
    return () => {
      shown.current.mounted = false
      releaseShown()
    }
  }, [releaseShown])

  // Never rejects (`throwOnError` is off).
  const refetch = useCallback(async () => {
    const result = await run()
    await new Promise<void>((release) => {
      waiters.current.push({
        data: result.data,
        dataUpdatedAt: result.dataUpdatedAt,
        errorUpdateCount: result.errorUpdateCount,
        release,
      })
      releaseShown()
    })
  }, [run, releaseShown])
  return {
    data: query.data ?? null,
    error: query.error,
    // Nothing to show yet: a first load, or a retry after a first load failed.
    loading: query.data === undefined && (query.isFetching || (query.isPending && enabled)),
    refetch,
  }
}

/**
 * Data from the API, shared by everything showing the same key at the same time: one request, and a `refetch` or
 * `invalidateQueries` from any of them updates them all. Dropped once nothing shows it (`gcTime: 0`), so opening a
 * page always loads it afresh. That matters: pages seed drafts from what they load (notes, titles), and a stale
 * cached copy there would be saved over newer content.
 */
export function useApiQuery<T>(queryKey: QueryKey, queryFn: () => Promise<T>, options: ApiQueryOptions = {}) {
  return useAsyncState(queryKey, queryFn, options, 0)
}

/**
 * Like `useApiQuery`, but kept between pages and shown at once on the next mount (which still refetches). Only for
 * data no page seeds a long-lived draft from, whose every write updates the cache: app settings, modules, years.
 */
function useCachedQuery<T>(queryKey: QueryKey, queryFn: () => Promise<T>) {
  return useAsyncState(queryKey, queryFn, {}, undefined)
}

export function useAppSettings(): AsyncState<AppSettings> {
  return useCachedQuery(queryKeys.appSettings, getAppSettings)
}

/** Every year's modules. */
export function useModules() {
  return useCachedQuery(queryKeys.modules, listModules)
}

/** The module list fetched afresh outside a component (e.g. each time the command palette opens), into the cache. */
export function fetchModules() {
  return queryClient.fetchQuery({ queryKey: queryKeys.modules, queryFn: listModules, staleTime: 0 })
}

export function useYears() {
  return useCachedQuery(queryKeys.years, listYears)
}

/** Saves app settings and puts the saved copy in the cache, so every reader updates. Use instead of `updateAppSettings`. */
export async function saveAppSettings(input: AppSettingsUpdate): Promise<AppSettings> {
  const saved = await updateAppSettings(input)
  queryClient.setQueryData(queryKeys.appSettings, saved)
  return saved
}

/** After creating, editing or deleting a module. Years too, which carry their modules' count and credits. */
export async function invalidateModules() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.modules }),
    queryClient.invalidateQueries({ queryKey: queryKeys.years }),
  ])
}

/**
 * After a change to calendar feeds, their links, personal events or lectures. They all feed what calendars, lecture
 * lists and modules (next lecture) show; only what's on screen refetches, so this can be broad.
 */
export async function invalidateSchedule() {
  await Promise.all(
    [['calendar'], ['lectures'], ['module'], queryKeys.modules].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  )
}

/** After changing years. App settings too: deleting the current year nulls `current_year_id`, and undoing it restores it. */
export async function invalidateYears() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.years }),
    queryClient.invalidateQueries({ queryKey: queryKeys.appSettings }),
  ])
}
