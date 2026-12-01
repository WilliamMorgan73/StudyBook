import { describe, expect, it } from 'vitest'

import type { ModuleSummary, Year } from '@/lib/api'
import type { AsyncState } from '@/lib/useAsync'
import { creditCapOf, currentYear, modulesInYear, otherYearName } from '@/lib/years'

const year = (id: number, credit_cap: number | null = null): Year => ({
  id,
  name: `Year ${id}`,
  position: id,
  weighting: null,
  credit_cap,
  module_count: 0,
  credits_used: 0,
})

describe('currentYear', () => {
  it('is the chosen year, else the first one (after the chosen one was deleted)', () => {
    const years = [year(1), year(2)]
    expect(currentYear(years, { current_year_id: 2 })?.id).toBe(2)
    expect(currentYear(years, { current_year_id: null })?.id).toBe(1)
    expect(currentYear(years, { current_year_id: 9 })?.id).toBe(1)
  })

  it('is null until the years load', () => {
    expect(currentYear(null, { current_year_id: 1 })).toBeNull()
  })
})

describe('creditCapOf', () => {
  it("is the cap of the module's own year", () => {
    const years = [year(1, 120), year(2)]
    expect(creditCapOf(years, 1)).toBe(120)
    expect(creditCapOf(years, 2)).toBeNull()
    expect(creditCapOf(years, null)).toBeNull()
  })
})

const state = <T,>(data: T | null, extra: Partial<AsyncState<T>> = {}): AsyncState<T> => ({
  data,
  error: null,
  loading: false,
  refetch: async () => {},
  ...extra,
})

const mod = (id: number, year_id: number) => ({ id, year_id }) as ModuleSummary

describe('modulesInYear', () => {
  const modules = state([mod(1, 1), mod(2, 2), mod(3, 2)])

  it("keeps the current year's modules", () => {
    const years = state([year(1), year(2)])
    expect(modulesInYear(modules, years, year(2)).data?.map((m) => m.id)).toEqual([2, 3])
  })

  it("is loading, not every module, until the years arrive", () => {
    const result = modulesInYear(modules, state<Year[]>(null, { loading: true }), null)
    expect(result.data).toBeNull()
    expect(result.loading).toBe(true)
  })

  it("shows every module if the years can't load", () => {
    const result = modulesInYear(modules, state<Year[]>(null, { error: new Error('offline') }), null)
    expect(result.data).toHaveLength(3)
  })
})

describe('otherYearName', () => {
  const years = [year(1), year(2)]

  it("names the module's year only when it isn't the current one", () => {
    expect(otherYearName(years, { current_year_id: 2 }, 1)).toBe('Year 1')
    expect(otherYearName(years, { current_year_id: 2 }, 2)).toBeNull()
    expect(otherYearName(null, { current_year_id: 2 }, 1)).toBeNull()
  })
})
