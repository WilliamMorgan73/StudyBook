import { describe, expect, it } from 'vitest'

import type { ModuleSummary, Year } from '@/lib/api'
import { degreeProgress, degreeRingSegments, yearProgress } from '@/lib/degree'

const year = (id: number, weighting: number | null): Year => ({
  id,
  name: `Year ${id}`,
  position: id,
  weighting,
  credit_cap: 120,
  module_count: 0,
  credits_used: 0,
})

const mod = (id: number, yearId: number, credits: number | null, achieved: number, completed = achieved) =>
  ({
    id,
    year_id: yearId,
    credits,
    color: '#123456',
    completion_progress: { achieved_fraction: achieved, completed_fraction: completed },
  }) as ModuleSummary

describe('yearProgress', () => {
  it('weights modules by credits', () => {
    const p = yearProgress(year(1, 50), [mod(1, 1, 20, 1), mod(2, 1, 60, 0), mod(3, 2, 60, 1)])
    expect(p.achieved).toBeCloseTo(0.25)
    expect(p.empty).toBe(false)
  })

  it('is empty with no modules or no work handed in', () => {
    expect(yearProgress(year(1, 50), []).empty).toBe(true)
    expect(yearProgress(year(1, 50), [mod(1, 1, 20, 0)]).empty).toBe(true)
  })
})

describe('degreeProgress', () => {
  it('weights the years by their share of the weightings', () => {
    // Years at 33% and 67%: 0.33/1.00 × 0.6 + 0.67/1.00 × 0.3.
    const d = degreeProgress([year(1, 33), year(2, 67)], [mod(1, 1, 60, 0.6), mod(2, 2, 60, 0.3)])!
    expect(d.years.map((y) => y.share)).toEqual([0.33, 0.67])
    expect(d.achieved).toBeCloseTo(0.33 * 0.6 + 0.67 * 0.3)
  })

  it('makes the only weighted year the whole ring', () => {
    const d = degreeProgress([year(1, null), year(2, 40)], [mod(1, 1, 60, 1), mod(2, 2, 60, 0.5)])!
    expect(d.years.map((y) => [y.year.id, y.share])).toEqual([[2, 1]])
    expect(d.achieved).toBeCloseTo(0.5)
  })

  it('is null when no year is weighted', () => {
    expect(degreeProgress([year(1, null), year(2, 0)], [])).toBeNull()
  })
})

describe('degreeRingSegments', () => {
  it("fills each year's slot and leaves the rest of it as track", () => {
    const modules = [mod(1, 1, 60, 0.5, 0.75), mod(2, 2, 60, 0)]
    const d = degreeProgress([year(1, 25), year(2, 75)], modules)!
    const segments = degreeRingSegments(d, modules)
    // Every year's arcs add up to its share, so year 2 starts a quarter of the way round.
    const byYear = (id: number) => segments.filter((s) => s.id === id).reduce((sum, s) => sum + s.fraction, 0)
    expect(byYear(1)).toBeCloseTo(0.25)
    expect(byYear(2)).toBeCloseTo(0.75)
    expect(segments.filter((s) => s.id === 1 && s.color === 'transparent')[0].fraction).toBeCloseTo(0.25 * 0.25)
  })
})
