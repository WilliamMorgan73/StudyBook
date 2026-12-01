import type { AppSettings, ModuleSummary, Year } from '@/lib/api'
import type { AsyncState } from '@/lib/useAsync'

/** The year the app shows: `current_year_id`, else (that year was deleted) the first year, as the backend's
 * `crud/years.py::current_year` decides. Null only while the years haven't loaded. */
export function currentYear(
  years: Year[] | null,
  settings: Pick<AppSettings, 'current_year_id'> | null,
): Year | null {
  if (!years || years.length === 0) return null
  return years.find((y) => y.id === settings?.current_year_id) ?? years[0]
}

/** The credit cap of the year a module belongs to; null when there's none (or no limit). */
export function creditCapOf(years: Year[] | null, yearId: number | null): number | null {
  return years?.find((y) => y.id === yearId)?.credit_cap ?? null
}

/**
 * `modules` narrowed to the current year (#101), for the parts of the Overview that follow the year switcher.
 * Loading until both have loaded, so the other years' modules never flash up first; if the years can't load,
 * every module.
 */
export function modulesInYear(
  modules: AsyncState<ModuleSummary[]>,
  years: AsyncState<Year[]>,
  year: Year | null,
): AsyncState<ModuleSummary[]> {
  if (years.error && !years.data) return modules
  const data = modules.data && years.data ? modules.data.filter((m) => m.year_id === year?.id) : null
  return { ...modules, data, loading: modules.loading || (years.loading && !years.data) }
}

/** The name of a module's year when it isn't the current one, for the module page's chip; else null. */
export function otherYearName(
  years: Year[] | null,
  settings: Pick<AppSettings, 'current_year_id'> | null,
  yearId: number | null,
): string | null {
  const current = currentYear(years, settings)
  if (!current || yearId === null || yearId === current.id) return null
  return years?.find((y) => y.id === yearId)?.name ?? null
}
