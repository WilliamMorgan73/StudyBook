import { useMemo, useState } from 'react'

import { Check } from 'lucide-react'

import { useOverview } from '@/components/dashboard/overviewContext'
import { LoadSwap } from '@/components/LoadSwap'
import { AnimatedNumber, RadialProgress } from '@/components/RadialProgress'
import { Skeleton } from '@/components/ui/skeleton'
import { degreeProgress, degreeRingSegments, yearProgress } from '@/lib/degree'
import { useElementSize } from '@/lib/useElementSize'

/** As the Progress ring: it grows with the widget up to RING_MAX, needs RING_FULL for its caption, never below RING_FLOOR. */
const RING_FLOOR = 40
const RING_FULL = 136
const RING_MAX = 320

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

/**
 * Degree progress (#147): one ring for the whole degree, with a slot per weighted year sized by its
 * share of the weightings, filled like the Progress ring. Hovering a year (on the ring or in the
 * legend) shows that year's own figure in the middle.
 */
export function DegreeProgressWidget() {
  const { years, allModules } = useOverview()
  const [activeYearId, setActiveYearId] = useState<number | null>(null)
  const [sizeRef, size] = useElementSize<HTMLDivElement>()

  const degree = useMemo(
    () => (years && allModules.data ? degreeProgress(years, allModules.data) : null),
    [years, allModules.data],
  )
  const segments = useMemo(
    () => (degree && allModules.data ? degreeRingSegments(degree, allModules.data) : []),
    [degree, allModules.data],
  )
  const active = degree?.years.find((y) => y.year.id === activeYearId) ?? null
  const loading = years === null || allModules.loading

  // Room under the ring for the caption and a legend row per couple of years.
  const legendRoom = degree ? 44 + Math.ceil(degree.years.length / 2) * 22 : 0
  const showLegend = Math.min(size.width, size.height - legendRoom) >= RING_FULL
  const room = Math.min(size.width, showLegend ? size.height - legendRoom : size.height)
  const ringSize = Math.round(Math.min(RING_MAX, Math.max(RING_FLOOR, room)))
  const showCaption = ringSize >= RING_FULL
  const scale = ringSize / RING_FULL

  return (
    <div ref={sizeRef} className="flex min-h-0 flex-1 items-center justify-center">
      <LoadSwap loading={loading} skeleton={<Skeleton className="size-32 rounded-full" />}>
        {!loading && degree === null && (
          <div className="max-w-56 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">No weighted years</p>
            <p>Set year weightings in Settings → Years.</p>
          </div>
        )}
        {degree && size.width > 0 && (
          <div className="flex flex-col items-center gap-3">
            <div className="relative flex items-center justify-center">
              <RadialProgress
                segments={segments}
                size={ringSize}
                strokeWidth={Math.round(13 * Math.sqrt(scale))}
                activeId={activeYearId}
                onActiveChange={(id) => setActiveYearId(id as number | null)}
              />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                <p className="font-semibold tabular-nums" style={{ fontSize: `${1.875 * Math.sqrt(scale)}rem` }}>
                  <AnimatedNumber value={Math.round((active?.achieved ?? degree.achieved) * 100)} />%
                </p>
                {showCaption && (
                  <div className="w-full text-xs text-muted-foreground">
                    {active ? (
                      <>
                        <p className="truncate font-medium text-foreground">{active.year.name}</p>
                        <p>{percent(active.share)} of the degree</p>
                      </>
                    ) : (
                      <>
                        <p>of the degree</p>
                        <p className="text-muted-foreground/70">{percent(degree.completed)} submitted</p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {showLegend && (
              <div className="flex flex-col items-center gap-1">
                <ul className="flex flex-wrap justify-center gap-x-1 gap-y-0.5 text-xs" onPointerLeave={() => setActiveYearId(null)}>
                  {degree.years.map((y) => (
                    <li key={y.year.id}>
                      <button
                        type="button"
                        onPointerEnter={() => setActiveYearId(y.year.id)}
                        onFocus={() => setActiveYearId(y.year.id)}
                        onBlur={() => setActiveYearId(null)}
                        title={`${y.empty ? 'No marks yet' : `${percent(y.achieved)} achieved`}; weighs ${percent(y.share)} of the degree`}
                        className={`flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-opacity ${
                          activeYearId !== null && activeYearId !== y.year.id ? 'opacity-40' : ''
                        }`}
                      >
                        <span>{y.year.name}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {y.empty ? 'no marks yet' : percent(y.achieved)} · {percent(y.share)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {/* So a partly weighted degree doesn't read as final. */}
                <p className="text-center text-xs text-muted-foreground">
                  Based on weighted years: {degree.years.map((y) => y.year.name).join(', ')}
                </p>
              </div>
            )}
          </div>
        )}
      </LoadSwap>
    </div>
  )
}

/**
 * Years (#147): a card per year with its weighting, credits and progress. The current year is
 * marked, and clicking another makes it current, as the header's year switcher does.
 */
export function YearsWidget() {
  const { years, allModules, currentYear, switchYear } = useOverview()
  const [switching, setSwitching] = useState<number | null>(null)

  async function choose(yearId: number) {
    if (yearId === currentYear?.id || switching !== null) return
    setSwitching(yearId)
    try {
      await switchYear(yearId)
    } finally {
      setSwitching(null)
    }
  }

  return (
    <LoadSwap loading={years === null} skeleton={<Skeleton className="h-24 w-full" />}>
      <ul className="grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3">
        {[...(years ?? [])]
          .sort((a, b) => a.position - b.position)
          .map((year) => {
            const current = year.id === currentYear?.id
            const progress = yearProgress(year, allModules.data ?? [])
            return (
              <li key={year.id}>
                <button
                  type="button"
                  onClick={() => void choose(year.id)}
                  aria-current={current ? 'true' : undefined}
                  disabled={switching !== null}
                  title={current ? 'The current year' : `Switch to ${year.name}`}
                  className={`flex w-full flex-col gap-1.5 rounded-lg border p-3 text-left text-sm transition-colors ${
                    current ? 'border-primary bg-primary/5' : 'hover:bg-accent'
                  } ${switching === year.id ? 'opacity-60' : ''}`}
                >
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium">{year.name}</span>
                    {current && (
                      <span className="flex items-center gap-1 text-xs text-primary">
                        <Check className="size-3.5" aria-hidden /> Current
                      </span>
                    )}
                  </span>
                  <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span>{year.weighting ? `${year.weighting}% of degree` : 'Not weighted'}</span>
                    <span className="tabular-nums">
                      {year.credit_cap !== null
                        ? `${year.credits_used} / ${year.credit_cap} credits`
                        : `${year.credits_used} credits`}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-xs">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, progress.achieved * 100)}%` }}
                      />
                    </span>
                    <span className="w-20 text-right text-muted-foreground tabular-nums">
                      {progress.empty ? 'No marks yet' : `${percent(progress.achieved)} achieved`}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
      </ul>
    </LoadSwap>
  )
}
