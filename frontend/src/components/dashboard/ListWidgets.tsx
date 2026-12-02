import { useMemo } from 'react'
import { Link } from 'react-router-dom'

import { motion } from 'motion/react'

import { AddModuleDialog } from '@/components/AddModuleDialog'
import { AddModuleTile } from '@/components/AddModuleTile'
import { AssignmentItem } from '@/components/AssignmentItem'
import { useOverview } from '@/components/dashboard/overviewContext'
import { useWidgetConfig } from '@/components/dashboard/widgetInstance'
import { LoadSwap } from '@/components/LoadSwap'
import { ModuleCard } from '@/components/ModuleCard'
import { QuickTodoList } from '@/components/QuickTodoList'
import { StudySession } from '@/components/StudySession'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { WidgetError } from '@/components/WidgetError'
import { listDueFlashcards, listRevisionSessions, listUpcomingAssignments, updateRevisionSession } from '@/lib/api'
import { filterModules, MODULES_SHOWN_LABELS, MODULES_WIDGET_CONFIG, type ModulesShown } from '@/lib/moduleCompletion'
import { enter, fadeUp, stagger } from '@/lib/motion'
import { queryKeys, useApiQuery, withSample } from '@/lib/queries'
import { revisionSessionUrl } from '@/lib/revision'
import { useSampleData } from '@/lib/sampleData'
import { creditCapOf } from '@/lib/years'

/** Enough to fill a tall widget; it scrolls past that. */
const UPCOMING_LIMIT = 20

export function UpcomingWidget() {
  const { moduleName, currentYear } = useOverview()
  const sample = useSampleData()
  const yearId = currentYear?.id ?? null
  const assignments = useApiQuery(withSample(sample, queryKeys.upcomingAssignments(UPCOMING_LIMIT, yearId)), () =>
    sample ? Promise.resolve(sample.upcomingAssignments) : listUpcomingAssignments(UPCOMING_LIMIT, yearId),
  )

  return (
    <>
      {assignments.error && (
        <WidgetError
          message="Couldn't load assignments."
          onRetry={assignments.refetch}
          className="mb-2"
        />
      )}
      <LoadSwap loading={assignments.loading} skeleton={<Skeleton className="h-40 w-full" />}>
        {assignments.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">{"Nothing due — you're all caught up."}</p>
        )}
        {assignments.data && assignments.data.length > 0 && (
          <motion.div className="space-y-1" variants={stagger(0.04)} {...enter}>
            {assignments.data.map((a) => (
              <motion.div key={a.id} variants={fadeUp}>
                <AssignmentItem assignment={a} moduleName={moduleName(a.module_id)} />
              </motion.div>
            ))}
          </motion.div>
        )}
      </LoadSwap>
    </>
  )
}

/** General to-dos, and each module's own under its name, with a filter. */
export function TodoWidget() {
  // To-dos aren't tied to a year, so every module's list shows.
  const { allModules: modules } = useOverview()
  return <QuickTodoList modules={modules.data ?? []} />
}

/** Module cards in as many columns as the widget's width allows, so a narrow widget is a column. */
export function ModulesWidget() {
  const { modules, years, currentYear } = useOverview()
  const [{ show }] = useWidgetConfig(MODULES_WIDGET_CONFIG)
  const sample = useSampleData()
  // `modules` is the current year's, where new modules go, so that's the cap with room or not. Completed
  // modules still count.
  const maxCredits = currentYear?.credit_cap ?? null
  const usedCredits = (modules.data ?? []).reduce((sum, m) => sum + (m.credits ?? 0), 0)
  const hasCreditRoom = maxCredits === null || usedCredits < maxCredits
  const shown = filterModules(modules.data ?? [], show)
  const showAddTile = hasCreditRoom && show !== 'completed'
  const columns = 'grid gap-3 @md:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-5'

  return (
    <>
      {modules.error && (
        <WidgetError
          message="Couldn't load modules."
          onRetry={modules.refetch}
          className="mb-2"
        />
      )}
      <LoadSwap
        loading={modules.loading}
        skeleton={
          <div className={columns}>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        }
      >
        {modules.data && (
          // The padding keeps the hover lift (2px up) and focus rings from being clipped by the
          // scrolling body; the top needs room for the lift plus the ring.
          <motion.div className={`${columns} px-0.5 pt-1.5 pb-0.5`} variants={stagger()} {...enter}>
            {shown.map((m) => (
              <motion.div key={m.id} variants={fadeUp} whileHover={{ y: -2 }}>
                <ModuleCard module={m} maxCredits={creditCapOf(years, m.year_id)} onCompletedChange={sample ? undefined : modules.refetch} />
              </motion.div>
            ))}
            {shown.length === 0 && !showAddTile && (
              <p className="py-2 text-sm text-muted-foreground">
                {show === 'completed' ? 'No completed modules yet.' : 'No open modules.'}
              </p>
            )}
            {showAddTile && (
              <motion.div variants={fadeUp} whileHover={{ y: -2 }}>
                <AddModuleDialog trigger={<AddModuleTile />} />
              </motion.div>
            )}
          </motion.div>
        )}
      </LoadSwap>
    </>
  )
}

export function ModulesSettings() {
  const [cfg, setCfg] = useWidgetConfig(MODULES_WIDGET_CONFIG)
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="modules-widget-show">Show</Label>
      <Select value={cfg.show} onValueChange={(v) => setCfg({ show: v as ModulesShown })}>
        <SelectTrigger id="modules-widget-show" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(MODULES_SHOWN_LABELS) as ModulesShown[]).map((show) => (
            <SelectItem key={show} value={show}>
              {MODULES_SHOWN_LABELS[show]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function RevisionTodayWidget() {
  const { moduleColor, moduleName, calendar } = useOverview()
  const sample = useSampleData()
  const sessions = useApiQuery(withSample(sample, queryKeys.todaysRevisionSessions), () => {
    const start = startOfToday()
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1)
    if (sample) {
      return Promise.resolve(sample.revisionSessions.filter((s) => new Date(s.starts_at) >= start && new Date(s.starts_at) < end))
    }
    return listRevisionSessions({ start, end })
  })

  async function setDone(id: number, done: boolean) {
    await updateRevisionSession(id, { done })
    // The calendar shows the same sessions' done state.
    await Promise.all([sessions.refetch(), calendar.calendar.refetch()])
  }

  return (
    <>
      {sessions.error && (
        <WidgetError
          message="Couldn't load revision sessions."
          onRetry={sessions.refetch}
          className="mb-2"
        />
      )}
      <LoadSwap loading={sessions.loading} skeleton={<Skeleton className="h-24 w-full" />}>
        {sessions.data?.length === 0 && <p className="text-sm text-muted-foreground">No revision planned today.</p>}
        {sessions.data && sessions.data.length > 0 && (
          <ul className="divide-y">
            {sessions.data.map((s) => (
              <li key={s.id} className="flex items-center gap-2 py-1.5 text-sm">
                <Checkbox
                  checked={s.done}
                  onCheckedChange={(checked) => setDone(s.id, checked === true)}
                  aria-label={`Mark ${s.exam_title} revision done`}
                />
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: moduleColor(s.module_id) }} aria-hidden />
                <Link
                  to={revisionSessionUrl(s)}
                  className={`min-w-0 flex-1 truncate hover:underline ${s.done ? 'text-muted-foreground line-through' : ''}`}
                >
                  {s.exam_title}
                  <span className="text-muted-foreground"> · {moduleName(s.module_id)}</span>
                </Link>
                <span className="shrink-0 text-muted-foreground">
                  {new Date(s.starts_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </LoadSwap>
    </>
  )
}

export function FlashcardsDueWidget() {
  // Flashcards come due across every year (#101), so this lists every year's modules.
  const { allModules: modules, moduleColor, moduleName } = useOverview()
  const sample = useSampleData()
  const due = useApiQuery(withSample(sample, queryKeys.dueFlashcards({})), () =>
    sample ? Promise.resolve(sample.dueFlashcards) : listDueFlashcards({}),
  )

  // Due counts per module, in the modules list's order.
  const rows = useMemo(() => {
    const counts = new Map<number, number>()
    for (const card of due.data ?? []) counts.set(card.module_id, (counts.get(card.module_id) ?? 0) + 1)
    const order = (modules.data ?? []).map((m) => m.id)
    return [...counts.entries()].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
  }, [due.data, modules.data])

  return (
    <>
      {due.error && (
        <WidgetError
          message="Couldn't load flashcards."
          onRetry={due.refetch}
          className="mb-2"
        />
      )}
      <LoadSwap loading={due.loading} skeleton={<Skeleton className="h-24 w-full" />}>
        {due.data?.length === 0 && <p className="text-sm text-muted-foreground">No cards due.</p>}
        {rows.length > 0 && (
          <ul className="divide-y">
            {rows.map(([moduleId, count]) => (
              <li key={moduleId} className="flex items-center gap-2 py-1.5 text-sm">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: moduleColor(moduleId) }} aria-hidden />
                <Link to={`/modules/${moduleId}`} className="min-w-0 flex-1 truncate hover:underline">
                  {moduleName(moduleId)}
                </Link>
                <span className="shrink-0 text-muted-foreground tabular-nums">{count} due</span>
                <StudySession scope={{ moduleId }} title={moduleName(moduleId)} color={moduleColor(moduleId)} onFinished={due.refetch} />
              </li>
            ))}
          </ul>
        )}
      </LoadSwap>
    </>
  )
}
