import type { RadialProgressSegment } from '@/components/RadialProgress'
import type { ModuleSummary, Year } from '@/lib/api'
import { progressRingSegments } from '@/lib/progress'

/** A year's progress: credit-weighted over its modules, as the Progress ring computes it. */
export interface YearProgress {
  year: Year
  achieved: number
  completed: number
  /** True when no module in the year has any submitted or graded work yet. */
  empty: boolean
}

/** A module's weight within its year: its credits, or 1 when they aren't set (as the Progress ring does). */
const creditsOf = (m: ModuleSummary) => m.credits ?? 1

export function yearProgress(year: Year, modules: ModuleSummary[]): YearProgress {
  const own = modules.filter((m) => m.year_id === year.id)
  const total = own.reduce((sum, m) => sum + creditsOf(m), 0)
  if (total === 0) return { year, achieved: 0, completed: 0, empty: true }
  const sum = (pick: (m: ModuleSummary) => number) => own.reduce((acc, m) => acc + creditsOf(m) * pick(m), 0) / total
  return {
    year,
    achieved: sum((m) => m.completion_progress.achieved_fraction),
    completed: sum((m) => m.completion_progress.completed_fraction),
    empty: own.every((m) => m.completion_progress.completed_fraction === 0),
  }
}

/** A weighted year's place in the degree: `share` is its weighting over all the weightings. */
export interface DegreeYear extends YearProgress {
  share: number
}

export interface DegreeProgress {
  /** The weighted years, in order; the others count for nothing towards the degree. */
  years: DegreeYear[]
  /** Σ share × year.achieved. */
  achieved: number
  completed: number
}

/**
 * The degree's progress (#147), normalised over the years with a weighting, so a degree with only
 * some years weighted still reads out of 100%. Null when no year has a weighting.
 */
export function degreeProgress(years: Year[], modules: ModuleSummary[]): DegreeProgress | null {
  const weighted = years.filter((y) => (y.weighting ?? 0) > 0)
  const total = weighted.reduce((sum, y) => sum + (y.weighting ?? 0), 0)
  if (total === 0) return null
  const degreeYears = weighted.map((year) => ({ ...yearProgress(year, modules), share: (year.weighting ?? 0) / total }))
  return {
    years: degreeYears,
    achieved: degreeYears.reduce((sum, y) => sum + y.share * y.achieved, 0),
    completed: degreeYears.reduce((sum, y) => sum + y.share * y.completed, 0),
  }
}

/**
 * The degree ring: a slot per weighted year sized by its share, filled like the Progress ring
 * (each module's achieved arc in its colour and the rest of what's been handed in faded, by
 * credits), with the rest of the slot left as bare track so the next year starts in its own place.
 * Every arc carries its year's id, so hovering highlights the whole year.
 */
export function degreeRingSegments(degree: DegreeProgress, modules: ModuleSummary[]): RadialProgressSegment[] {
  return degree.years.flatMap(({ year, share, completed }) => {
    const own = modules.filter((m) => m.year_id === year.id)
    const total = own.reduce((sum, m) => sum + creditsOf(m), 0)
    const filled =
      total === 0
        ? []
        : own.flatMap((m) =>
            progressRingSegments(m.completion_progress, m.color, (share * creditsOf(m)) / total).map((s) => ({
              ...s,
              id: year.id,
            })),
          )
    return [...filled, { id: year.id, fraction: share * (1 - Math.min(1, completed)), color: 'transparent' }]
  })
}
