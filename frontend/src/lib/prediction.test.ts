import { describe, expect, it } from 'vitest'

import type { ModuleSummary, Year } from '@/lib/api'
import { classOf, DEFAULT_BOUNDARIES } from '@/lib/gradeTarget'
import type { ModuleStanding } from '@/lib/grades'
import { predictDegree } from '@/lib/prediction'

const year = (id: number, weighting: number | null): Year => ({
  id,
  name: `Year ${id}`,
  position: id,
  weighting,
  credit_cap: null,
  module_count: 0,
  credits_used: 0,
})

const mod = (id: number, yearId: number, credits: number | null = 60) => ({ id, year_id: yearId, credits }) as ModuleSummary

/** A module with `graded`% of it marked, scoring `average`% on that. */
const standing = (graded: number, average: number): ModuleStanding => ({
  achieved: (graded * average) / 100,
  remainingWeight: 100 - graded,
})

describe('predictDegree', () => {
  it('carries a weighted year’s average forward when the other has nothing graded', () => {
    const p = predictDegree([year(2, 40), year(3, 60)], [mod(1, 2), mod(2, 3)], new Map([[1, standing(50, 65)]]))!
    expect(p.predicted).toBeCloseTo(65)
    expect(classOf(p.predicted!, DEFAULT_BOUNDARIES)).toBe('upper')
    // Banked: 0.4 × 32.5% = 13%. Still to play: the rest of year 2 and all of year 3.
    expect(p.floor).toBeCloseTo(13)
    expect(p.ceiling).toBeCloseTo(13 + 0.4 * 50 + 60)
    expect(p.years.map((y) => y.average)).toEqual([65, null])
  })

  it('weights the years by their weightings', () => {
    const p = predictDegree(
      [year(1, 33), year(2, 67)],
      [mod(1, 1), mod(2, 2)],
      new Map([
        [1, standing(100, 72)],
        [2, standing(100, 58)],
      ]),
    )!
    expect(p.predicted).toBeCloseTo(0.33 * 72 + 0.67 * 58)
    expect(classOf(p.predicted!, DEFAULT_BOUNDARIES)).toBe('upper')
    expect(classOf(p.predicted!, { ...DEFAULT_BOUNDARIES, first: 62 })).toBe('first')
    // All graded, so the range closes on the prediction.
    expect(p.floor).toBeCloseTo(p.predicted!)
    expect(p.ceiling).toBeCloseTo(p.predicted!)
  })

  it('weights modules by credits, and counts unset credits as 1', () => {
    const p = predictDegree(
      [year(1, 100)],
      [mod(1, 1, 30), mod(2, 1, 10), mod(3, 1, null)],
      new Map([
        [1, standing(100, 80)],
        [2, standing(100, 40)],
        [3, standing(100, 40)],
      ]),
    )!
    expect(p.predicted).toBeCloseTo((30 * 80 + 10 * 40 + 1 * 40) / 41)
  })

  it('has no prediction but a full range with nothing graded, and is null with no weightings', () => {
    const p = predictDegree([year(1, 100)], [mod(1, 1)], new Map())!
    expect(p.predicted).toBeNull()
    expect([p.floor, p.ceiling]).toEqual([0, 100])
    expect(predictDegree([year(1, null)], [mod(1, 1)], new Map())).toBeNull()
  })

  it('keeps the prediction between the floor and the ceiling', () => {
    const p = predictDegree(
      [year(1, 25), year(2, 75)],
      [mod(1, 1), mod(2, 2), mod(3, 2, 15)],
      new Map([
        [1, standing(30, 90)],
        [2, standing(80, 20)],
      ]),
    )!
    expect(p.floor).toBeLessThanOrEqual(p.predicted!)
    expect(p.predicted!).toBeLessThanOrEqual(p.ceiling)
  })
})
