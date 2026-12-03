import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { useAssignmentData } from '@/components/dashboard/assignmentContext'
import { useModuleData } from '@/components/dashboard/moduleContext'
import { useOverview } from '@/components/dashboard/overviewContext'
import { LoadSwap } from '@/components/LoadSwap'
import { StudySession } from '@/components/StudySession'
import { Skeleton } from '@/components/ui/skeleton'
import { WidgetError } from '@/components/WidgetError'
import { listWeakestTopics, type WeakTopic } from '@/lib/api'
import { queryKeys, useApiQuery, withSample } from '@/lib/queries'
import { weaknessLabel } from '@/lib/revision'
import { useSampleData, type SampleData } from '@/lib/sampleData'

const LIMIT = 5
/** All of an assignment's covered topics: the route's maximum. */
const COVERED_LIMIT = 50

const LABEL_CLASS = {
  Weak: 'text-destructive',
  Fair: 'text-muted-foreground',
  Strong: 'text-emerald-600 dark:text-emerald-400',
} as const

/** The sample module's topics, from weak to strong, for setup previews. */
function sampleTopics(sample: SampleData, limit: number, moduleId?: number, submoduleIds?: number[]): WeakTopic[] {
  const scores = [0.74, 0.61, 0.48, 0.36, 0.22]
  return sample.module.submodules
    .map((s, i) => ({ s, weakness: scores[i] ?? 0.2 }))
    .filter(({ s }) => (moduleId === undefined || moduleId === sample.module.id) && (!submoduleIds || submoduleIds.includes(s.id)))
    .slice(0, limit)
    .map(({ s, weakness }) => ({
      id: s.id,
      title: s.title,
      module_id: sample.module.id,
      module_name: sample.module.name,
      weakness,
      card_count: 6,
    }))
}

/** The topics whose cards lapse most (the revision planner's weakness scores), each with Study. */
function WeakestTopics({
  moduleId,
  submoduleIds,
  limit = LIMIT,
  colorOf,
  showModule,
  footer,
}: {
  moduleId?: number
  /** Only these topics (an assignment's covered topics). */
  submoduleIds?: number[]
  limit?: number
  colorOf: (id: number) => string
  showModule: boolean
  /** Below the list, given the topics it shows. */
  footer?: (shown: WeakTopic[]) => ReactNode
}) {
  const sample = useSampleData()
  const filter = { limit, moduleId, submoduleIds }
  const topics = useApiQuery(withSample(sample, queryKeys.weakestTopics(filter)), () =>
    sample ? Promise.resolve(sampleTopics(sample, limit, moduleId, submoduleIds)) : listWeakestTopics(filter),
  )
  return (
    <>
      {topics.error && <WidgetError message="Couldn't load topics." onRetry={topics.refetch} className="mb-2" />}
      <LoadSwap loading={topics.loading} skeleton={<Skeleton className="h-28 w-full" />}>
        {topics.data?.length === 0 && <p className="text-sm text-muted-foreground">No topics with flashcards yet.</p>}
        {topics.data && topics.data.length > 0 && (
          <ul className="divide-y">
            {topics.data.map((t) => {
              const label = weaknessLabel(t.weakness)
              const color = colorOf(t.module_id)
              return (
                <li key={t.id} className="flex items-center gap-2 py-1.5">
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <Link to={`/modules/${t.module_id}/submodules/${t.id}`} className="block truncate text-sm font-medium hover:underline">
                      {t.title}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className={LABEL_CLASS[label]}>{label}</span>
                      {showModule && ` · ${t.module_name}`} · {t.card_count} card{t.card_count === 1 ? '' : 's'}
                    </p>
                  </div>
                  <StudySession scope={{ submoduleId: t.id }} title={t.title} color={color} onFinished={() => void topics.refetch()} />
                </li>
              )
            })}
          </ul>
        )}
        {topics.data && footer?.(topics.data)}
      </LoadSwap>
    </>
  )
}

export function WeakestTopicsWidget() {
  const { moduleColor } = useOverview()
  return <WeakestTopics colorOf={moduleColor} showModule />
}

export function ModuleWeakestTopicsWidget() {
  const { module } = useModuleData()
  return <WeakestTopics moduleId={module.id} colorOf={() => module.color} showModule={false} />
}

/**
 * Every covered topic with cards, weakest first, then the covered topics with none (nothing to
 * score them on). The caller shows `NoCoveredTopics` when there are no covered topics.
 */
export function AssignmentWeakestTopicsWidget() {
  const { assignment, module } = useAssignmentData()
  const covered = assignment.covered_submodules
  const color = module?.color ?? 'var(--muted-foreground)'
  return (
    <WeakestTopics
      submoduleIds={covered.map((s) => s.id)}
      limit={COVERED_LIMIT}
      colorOf={() => color}
      showModule={false}
      footer={(shown) => {
        const ranked = new Set(shown.map((t) => t.id))
        const without = covered.filter((s) => !ranked.has(s.id))
        return (
          without.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">No cards yet: {without.map((s) => s.title).join(', ')}</p>
          )
        )
      }}
    />
  )
}
