import { QueryClient, useQuery, type QueryKey } from '@tanstack/react-query'
import { useCallback } from 'react'

import {
  getAppSettings,
  listModules,
  listYears,
  updateAppSettings,
  type AppSettings,
  type AppSettingsUpdate,
} from '@/lib/api'
import type { AsyncState } from '@/lib/useAsync'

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
  appSettings: ['appSettings'],
  modules: ['modules'],
  years: ['years'],
} as const satisfies Record<string, QueryKey>

/** A query in `useAsync`'s shape, so readers of either work the same while the migration is under way. */
function useAsyncQuery<T>(queryKey: QueryKey, queryFn: () => Promise<T>): AsyncState<T> {
  const query = useQuery({ queryKey, queryFn })
  const { refetch: run } = query
  // Resolves once settled and never rejects (`throwOnError` is off), like `useAsync`'s.
  const refetch = useCallback(async () => {
    await run()
  }, [run])
  return {
    data: query.data ?? null,
    error: query.error,
    // Nothing to show yet: a first load, or a retry after a first load failed.
    loading: query.data === undefined && (query.isPending || query.isFetching),
    refetch,
  }
}

export function useAppSettings(): AsyncState<AppSettings> {
  return useAsyncQuery(queryKeys.appSettings, getAppSettings)
}

/** Every year's modules. */
export function useModules() {
  return useAsyncQuery(queryKeys.modules, listModules)
}

export function useYears() {
  return useAsyncQuery(queryKeys.years, listYears)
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

/** After changing years. App settings too: deleting the current year nulls `current_year_id`, and undoing it restores it. */
export async function invalidateYears() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.years }),
    queryClient.invalidateQueries({ queryKey: queryKeys.appSettings }),
  ])
}
