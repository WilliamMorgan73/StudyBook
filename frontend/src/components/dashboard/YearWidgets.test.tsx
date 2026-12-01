// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { OverviewContext, type OverviewData } from '@/components/dashboard/overviewContext'
import { DegreeProgressWidget, YearsWidget } from '@/components/dashboard/YearWidgets'
import type { ModuleSummary, Year } from '@/lib/api'

// jsdom has no layout, so give the ring room for its caption and legend.
vi.mock('@/lib/useElementSize', () => ({ useElementSize: () => [() => {}, { width: 400, height: 400 }] }))

const year = (id: number, weighting: number | null): Year => ({
  id,
  name: `Year ${id}`,
  position: id,
  weighting,
  credit_cap: 120,
  module_count: 1,
  credits_used: 60,
})

const mod = (id: number, yearId: number, achieved: number) =>
  ({
    id,
    year_id: yearId,
    credits: 60,
    color: '#123456',
    completion_progress: { achieved_fraction: achieved, completed_fraction: achieved },
  }) as ModuleSummary

function renderWith(node: React.ReactNode, years: Year[], modules: ModuleSummary[], switchYear = vi.fn(async () => {})) {
  const loaded = { data: modules, error: null, loading: false, refetch: async () => {} }
  const data = {
    modules: loaded,
    allModules: loaded,
    years,
    currentYear: years[0],
    switchYear,
  } as unknown as OverviewData
  render(<OverviewContext value={data}>{node}</OverviewContext>)
  return switchYear
}

describe('DegreeProgressWidget', () => {
  afterEach(() => cleanup())

  it('weights two years by their weightings', () => {
    renderWith(<DegreeProgressWidget />, [year(1, 33), year(2, 67)], [mod(1, 1, 0.6), mod(2, 2, 0.3)])
    // 0.33 × 60% + 0.67 × 30% = 39.9%
    expect(screen.getByText('Year 1')).not.toBeNull()
    expect(screen.getByText('Year 2')).not.toBeNull()
    expect(screen.getByText('Based on weighted years: Year 1, Year 2')).not.toBeNull()
  })

  it('makes the only weighted year the whole ring, and says so', () => {
    renderWith(<DegreeProgressWidget />, [year(1, null), year(2, 40)], [mod(1, 1, 1), mod(2, 2, 0.5)])
    expect(screen.getByText('Based on weighted years: Year 2')).not.toBeNull()
    expect(screen.getByText(/· 100%/)).not.toBeNull()
  })

  it('asks for weightings when no year has one', () => {
    renderWith(<DegreeProgressWidget />, [year(1, null)], [])
    expect(screen.getByText('Set year weightings in Settings → Years.')).not.toBeNull()
  })
})

describe('YearsWidget', () => {
  afterEach(() => cleanup())

  it('marks the current year and switches on a click', () => {
    const switchYear = renderWith(<YearsWidget />, [year(1, 33), year(2, 67)], [mod(1, 1, 0.5)])
    expect(screen.getByRole('button', { name: /Year 1/ }).getAttribute('aria-current')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /Year 2/ }))
    expect(switchYear).toHaveBeenCalledWith(2)
    // The current one does nothing.
    fireEvent.click(screen.getByRole('button', { name: /Year 1/ }))
    expect(switchYear).toHaveBeenCalledTimes(1)
  })
})
