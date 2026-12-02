import { useMemo } from 'react'

import { BoundariesEditor } from '@/components/dashboard/BoundariesEditor'
import { useOverview } from '@/components/dashboard/overviewContext'
import { useWidgetConfig } from '@/components/dashboard/widgetInstance'
import { LoadSwap } from '@/components/LoadSwap'
import { Skeleton } from '@/components/ui/skeleton'
import { WidgetError } from '@/components/WidgetError'
import { listAssignments, type Assignment } from '@/lib/api'
import { classLabel, DEGREE_CLASSES, PREDICTED_CLASS_CONFIG, type DegreeClass } from '@/lib/gradeTarget'
import { moduleStanding } from '@/lib/grades'
import { predictDegree, type Prediction } from '@/lib/prediction'
import { queryKeys, useApiQuery, withSample } from '@/lib/queries'
import { useSampleData } from '@/lib/sampleData'

/** A mark to one decimal place: what's shown and what's classed, so "60%" is never a 2:2. */
const mark = (n: number) => Math.round(n * 10) / 10
/** "64%", or "59.5%" when the decimal matters. */
const pct = (n: number) => `${mark(n)}%`
/** The class of a mark as shown. */
const classOfShown = (n: number, boundaries: Record<DegreeClass, number>) => classLabel(mark(n), boundaries)

/**
 * Predicted classification (#148): the mark on graded work so far, carried forward over the
 * weighted years (as Degree progress combines them), its class, and the range still possible from
 * 0% to full marks on everything not yet graded. Boundaries are this copy's own, in its ⚙.
 */
export function PredictedClassWidget() {
  const [cfg] = useWidgetConfig(PREDICTED_CLASS_CONFIG)
  const { years, allModules } = useOverview()
  const sample = useSampleData()
  const assignments = useApiQuery(
    withSample(sample, queryKeys.assignments),
    () =>
      sample
        ? Promise.resolve([
            ...sample.module.assignments,
            ...sample.upcomingAssignments.filter((a) => a.module_id !== sample.module.id),
          ])
        : listAssignments(),
  )

  const prediction = useMemo(() => {
    if (!years || !allModules.data || !assignments.data) return undefined
    const byModule = new Map<number, Assignment[]>()
    for (const a of assignments.data) byModule.set(a.module_id, [...(byModule.get(a.module_id) ?? []), a])
    const standings = new Map([...byModule].map(([id, own]) => [id, moduleStanding(own)]))
    return predictDegree(years, allModules.data, standings)
  }, [years, allModules.data, assignments.data])

  return (
    <>
      {assignments.error && <WidgetError message="Couldn't load grades." onRetry={assignments.refetch} className="mb-2" />}
      <LoadSwap loading={prediction === undefined && !assignments.error} skeleton={<Skeleton className="h-32 w-full" />}>
        {prediction === null && (
          <div className="flex flex-1 flex-col items-center justify-center text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">No weighted years</p>
            <p>Set year weightings in Settings → Years.</p>
          </div>
        )}
        {prediction && <PredictionView prediction={prediction} boundaries={cfg.boundaries} />}
      </LoadSwap>
    </>
  )
}

function PredictionView({ prediction, boundaries }: { prediction: Prediction; boundaries: Record<DegreeClass, number> }) {
  const { predicted, floor, ceiling } = prediction
  return (
    <div className="flex flex-col gap-4">
      {predicted === null ? (
        <div>
          <p className="text-lg font-semibold">No graded work yet</p>
          <p className="text-sm text-muted-foreground">A prediction appears once something in a weighted year is marked.</p>
        </div>
      ) : (
        <div>
          <p className="flex items-baseline gap-2">
            <span className="text-3xl font-semibold tabular-nums">{pct(predicted)}</span>
            <span className="text-lg font-medium">{classOfShown(predicted, boundaries)}</span>
          </p>
          <p className="text-sm text-muted-foreground">If you keep scoring what you have so far.</p>
        </div>
      )}

      <RangeBar prediction={prediction} boundaries={boundaries} />
      <p className="text-sm text-muted-foreground">
        {mark(floor) === mark(ceiling) ? (
          <>Everything is graded.</>
        ) : (
          <>
            Could finish anywhere from <span className="font-medium text-foreground tabular-nums">{pct(floor)}</span> (
            {classOfShown(floor, boundaries)}) to <span className="font-medium text-foreground tabular-nums">{pct(ceiling)}</span>{' '}
            ({classOfShown(ceiling, boundaries)}).
          </>
        )}
      </p>

      <ul className="divide-y text-sm">
        {prediction.years.map((y) => (
          <li key={y.year.id} className="flex items-center gap-2 py-1.5">
            <span className="min-w-0 flex-1 truncate">{y.year.name}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{Math.round(y.share * 100)}% of degree</span>
            <span className="w-28 text-right text-xs tabular-nums">
              {y.average === null ? (
                <span className="text-muted-foreground">Nothing graded</span>
              ) : (
                <>
                  {pct(y.average)} · {classOfShown(y.average, boundaries)}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 0–100% with the class boundaries marked, the possible range shaded and the prediction as a dot. */
function RangeBar({ prediction, boundaries }: { prediction: Prediction; boundaries: Record<DegreeClass, number> }) {
  const { predicted, floor, ceiling } = prediction
  return (
    <div className="relative pb-5" role="img" aria-label={`Possible range ${pct(floor)} to ${pct(ceiling)}`}>
      <div className="relative h-2 rounded-full bg-muted">
        <div
          className="absolute inset-y-0 rounded-full bg-primary/25"
          style={{ left: `${floor}%`, width: `${Math.max(0.5, ceiling - floor)}%` }}
        />
        {predicted !== null && (
          <div
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary"
            style={{ left: `${predicted}%` }}
          />
        )}
      </div>
      {DEGREE_CLASSES.map((c) => (
        <div key={c.id} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${boundaries[c.id]}%` }}>
          <span className="h-2 w-px bg-foreground/30" />
          <span className="mt-1 text-[0.65rem] leading-none text-muted-foreground">{c.label}</span>
        </div>
      ))}
    </div>
  )
}

export function PredictedClassSettings() {
  const [cfg, setCfg] = useWidgetConfig(PREDICTED_CLASS_CONFIG)
  return (
    <BoundariesEditor
      value={cfg.boundaries}
      onChange={(boundaries) => setCfg(PREDICTED_CLASS_CONFIG.normalize({ ...cfg, boundaries }))}
    />
  )
}
