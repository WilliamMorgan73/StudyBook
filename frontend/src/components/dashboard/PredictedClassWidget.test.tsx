// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { OverviewContext, type OverviewData } from '@/components/dashboard/overviewContext'
import { PredictedClassWidget } from '@/components/dashboard/PredictedClassWidget'
import { WidgetInstanceContext } from '@/components/dashboard/widgetInstance'
import type { Assignment, ModuleSummary, Year } from '@/lib/api'
import { renderWithQuery } from '@/test/renderWithQuery'

const shell = vi.hoisted(() => ({ assignments: [] as Partial<Assignment>[] }))
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  listAssignments: async () => shell.assignments,
}))

const year = (id: number, weighting: number | null): Year => ({
  id,
  name: `Year ${id}`,
  position: id,
  weighting,
  credit_cap: null,
  module_count: 1,
  credits_used: 60,
})
const mod = (id: number, yearId: number) => ({ id, year_id: yearId, credits: 60 }) as ModuleSummary
const graded = (moduleId: number, weight: number, score: number): Partial<Assignment> => ({
  module_id: moduleId,
  status: 'graded',
  weight_percent: weight,
  grade_earned: score,
  grade_max: 100,
})

function renderWidget(years: Year[], modules: ModuleSummary[], config = {}) {
  const loaded = { data: modules, error: null, loading: false, refetch: async () => {} }
  const data = { modules: loaded, allModules: loaded, years } as unknown as OverviewData
  renderWithQuery(
    <OverviewContext value={data}>
      <WidgetInstanceContext value={{ id: 'p', config, setConfig: () => {} }}>
        <PredictedClassWidget />
      </WidgetInstanceContext>
    </OverviewContext>,
  )
}

describe('PredictedClassWidget', () => {
  afterEach(() => cleanup())

  it('predicts the mark and class, with the range', async () => {
    // 0.33 × 72 + 0.67 × 58 = 62.62
    shell.assignments = [graded(1, 100, 72), graded(2, 100, 58)]
    renderWidget([year(1, 33), year(2, 67)], [mod(1, 1), mod(2, 2)])
    expect(await screen.findByText('62.6%')).not.toBeNull()
    expect(screen.getByText('62.6%').parentElement!.textContent).toBe('62.6%2:1')
    expect(screen.getByText('Everything is graded.')).not.toBeNull()
  })

  it('uses its own boundaries', async () => {
    shell.assignments = [graded(1, 100, 72), graded(2, 100, 58)]
    renderWidget([year(1, 33), year(2, 67)], [mod(1, 1), mod(2, 2)], {
      boundaries: { first: 62, upper: 60, lower: 50, third: 40 },
    })
    const headline = (await screen.findByText('62.6%')).parentElement!
    expect(headline.textContent).toBe('62.6%First')
  })

  it('says when nothing is graded, and when no year is weighted', async () => {
    shell.assignments = []
    renderWidget([year(1, 100)], [mod(1, 1)])
    expect(await screen.findByText('No graded work yet')).not.toBeNull()
    cleanup()
    renderWidget([year(1, null)], [mod(1, 1)])
    expect(await screen.findByText('Set year weightings in Settings → Years.')).not.toBeNull()
  })
})
