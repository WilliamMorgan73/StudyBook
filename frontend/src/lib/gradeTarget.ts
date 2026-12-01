// The Grade target widget's settings (#98): a UK degree class or a percentage to aim for, and the
// class boundaries (UK defaults, editable).

import type { WidgetConfigSpec } from '@/lib/dashboardLayout'

export type DegreeClass = 'first' | 'upper' | 'lower' | 'third'

export const DEGREE_CLASSES: { id: DegreeClass; label: string }[] = [
  { id: 'first', label: 'First' },
  { id: 'upper', label: '2:1' },
  { id: 'lower', label: '2:2' },
  { id: 'third', label: 'Third' },
]

export const DEFAULT_BOUNDARIES: Record<DegreeClass, number> = { first: 70, upper: 60, lower: 50, third: 40 }

export interface GradeTargetConfig extends Record<string, unknown> {
  /** A class (aim for its boundary) or `custom` (aim for `percent`). */
  target: DegreeClass | 'custom'
  percent: number
  boundaries: Record<DegreeClass, number>
}

const clampPercent = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value * 10) / 10)) : fallback

/** Stored class boundaries, each a clamped percentage, falling back to the UK defaults. */
export function normalizeBoundaries(raw: unknown): Record<DegreeClass, number> {
  const b = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  return {
    first: clampPercent(b.first, DEFAULT_BOUNDARIES.first),
    upper: clampPercent(b.upper, DEFAULT_BOUNDARIES.upper),
    lower: clampPercent(b.lower, DEFAULT_BOUNDARIES.lower),
    third: clampPercent(b.third, DEFAULT_BOUNDARIES.third),
  }
}

export const GRADE_TARGET_CONFIG: WidgetConfigSpec<GradeTargetConfig> = {
  normalize(raw) {
    const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
    const target = r.target === 'custom' || DEGREE_CLASSES.some((c) => c.id === r.target) ? (r.target as GradeTargetConfig['target']) : 'upper'
    return { target, percent: clampPercent(r.percent, 60), boundaries: normalizeBoundaries(r.boundaries) }
  },
}

/** The Predicted classification widget's settings (#148): just its own class boundaries. */
export interface PredictedClassConfig extends Record<string, unknown> {
  boundaries: Record<DegreeClass, number>
}

export const PREDICTED_CLASS_CONFIG: WidgetConfigSpec<PredictedClassConfig> = {
  normalize(raw) {
    const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
    return { boundaries: normalizeBoundaries(r.boundaries) }
  },
}

/** The mark (%) the settings aim for. */
export function targetPercent(cfg: GradeTargetConfig): number {
  return cfg.target === 'custom' ? cfg.percent : cfg.boundaries[cfg.target]
}

/** "a 2:1" / "a First" / "60%": the target as the widget says it. */
export function targetLabel(cfg: GradeTargetConfig): string {
  if (cfg.target === 'custom') return `${cfg.percent}%`
  const label = DEGREE_CLASSES.find((c) => c.id === cfg.target)!.label
  return `a ${label}`
}

/** The class a mark falls in with these boundaries, or null below a Third. */
export function classOf(mark: number, boundaries: Record<DegreeClass, number>): DegreeClass | null {
  return DEGREE_CLASSES.find((c) => mark >= boundaries[c.id])?.id ?? null
}

/** "First", "2:1", … for a mark, or "Below a Third". */
export function classLabel(mark: number, boundaries: Record<DegreeClass, number>): string {
  const cls = classOf(mark, boundaries)
  return cls ? DEGREE_CLASSES.find((c) => c.id === cls)!.label : 'Below a Third'
}
