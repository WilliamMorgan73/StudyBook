import type { ModuleSummary, Year } from '@/lib/api'
import type { ModuleStanding } from '@/lib/grades'

/** One weighted year's part in the prediction. */
export interface PredictedYear {
  year: Year
  /** Its weighting over all the weightings. */
  share: number
  /** The mark on its graded work (credit-weighted across modules); null with nothing graded. */
  average: number | null
}

export interface Prediction {
  years: PredictedYear[]
  /** The current average carried forward over the weighted years with graded work; null with none. */
  predicted: number | null
  /** What's already banked: 0% on everything not yet graded. */
  floor: number
  /** Full marks on everything not yet graded. */
  ceiling: number
}

/**
 * The predicted degree mark (#148), in %. Years combine as Degree progress does: only weighted
 * years count, normalised over their weightings. A weighted year with nothing graded is left out
 * of the average but its whole share stays in the range. Modules weigh by credits (1 when unset).
 * Null when no year has a weighting.
 */
export function predictDegree(
  years: Year[],
  modules: ModuleSummary[],
  standings: Map<number, ModuleStanding>,
): Prediction | null {
  const weighted = years.filter((y) => (y.weighting ?? 0) > 0)
  const total = weighted.reduce((sum, y) => sum + (y.weighting ?? 0), 0)
  if (total === 0) return null

  let floor = 0
  let ceiling = 0
  let averaged = 0
  let averagedShare = 0
  const predictedYears = weighted.map((year) => {
    const share = (year.weighting ?? 0) / total
    let credits = 0
    let achieved = 0
    let graded = 0
    for (const m of modules) {
      if (m.year_id !== year.id) continue
      const w = m.credits ?? 1
      const standing = standings.get(m.id) ?? { achieved: 0, remainingWeight: 100 }
      credits += w
      achieved += w * standing.achieved
      graded += w * (100 - standing.remainingWeight)
    }
    // Banked and still-to-play, as fractions of the year (a year with no modules is all to play).
    const banked = credits === 0 ? 0 : achieved / (credits * 100)
    const remaining = credits === 0 ? 1 : (credits * 100 - graded) / (credits * 100)
    floor += share * banked * 100
    ceiling += share * (banked + remaining) * 100
    const average = graded > 0 ? (achieved / graded) * 100 : null
    if (average !== null) {
      averaged += share * average
      averagedShare += share
    }
    return { year, share, average }
  })

  return {
    years: predictedYears,
    predicted: averagedShare > 0 ? averaged / averagedShare : null,
    floor,
    ceiling,
  }
}
