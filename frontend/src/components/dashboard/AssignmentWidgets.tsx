import { CalendarPlus, Code2, ListChecks, Settings as SettingsIcon, SquarePlus } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'

import { AssignmentChecklist } from '@/components/AssignmentChecklist'
import { AttachmentEmbeds } from '@/components/AttachmentEmbeds'
import { useAssignmentData } from '@/components/dashboard/assignmentContext'
import { LectureRow } from '@/components/dashboard/ModuleWidgets'
import { FlashcardBrowser } from '@/components/flashcards/FlashcardBrowser'
import { TopicCardList } from '@/components/flashcards/TopicCardList'
import { MarkdownEditor } from '@/components/MarkdownEditor'
import { PlanRevisionDialog } from '@/components/PlanRevisionDialog'
import { NotepadArea } from '@/components/QuickNotepad'
import { RevisionPlan } from '@/components/RevisionPlan'
import { StudySession } from '@/components/StudySession'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { listRevisionSessions, updateAssignment, uploadAssignmentAttachment, type Assignment } from '@/lib/api'
import { cardsByTopic, isDue } from '@/lib/flashcards'
import { assignmentScore, outlookText, targetOutlook } from '@/lib/grades'
import { useModuleGradeTarget } from '@/lib/moduleGradeTarget'
import { queryKeys, useApiQuery, withSample } from '@/lib/queries'
import { useSampleData } from '@/lib/sampleData'
import { sessionBudget, stepBudget } from '@/lib/timeBudget'
import { cn } from '@/lib/utils'
import { countWords, wordLimitState } from '@/lib/wordCount'
import { DEFAULT_KEYBINDS } from '@/lib/keybinds'

/** The live editor for the assignment's notes. */
export function NotesWidget() {
  const { assignment, appSettings, notes, editorRef } = useAssignmentData()
  return (
    <MarkdownEditor
      ref={editorRef}
      value={notes.value}
      onChange={notes.onChange}
      onBlur={notes.save}
      onCommit={notes.save}
      attachments={assignment.attachments}
      foldStorageKey={`assignment:${assignment.id}`}
      onUploadFile={notes.upload}
      sourceMode={notes.sourceMode}
      placeholder="Plan the work, draft an outline, collect quotes…"
      minHeight="10rem"
      onNavigateWikilink={notes.navigateWikilink}
      fontSize={appSettings?.note_font_size}
      tableAlign={appSettings?.table_alignment}
      keybinds={
        appSettings
          ? {
              bold: appSettings.keybind_bold,
              italic: appSettings.keybind_italic,
              code: appSettings.keybind_code,
              wikilink: appSettings.keybind_wikilink,
            }
          : DEFAULT_KEYBINDS
      }
    />
  )
}

/** Insert (the block builder) and the Source toggle, in the Notes widget's header. */
export function NotesAction() {
  const { notes, editorRef } = useAssignmentData()
  return (
    <div className="-my-1 -mr-2 flex items-center">
      <Button variant="ghost" size="sm" onClick={() => editorRef.current?.openBlockDialog()}>
        <SquarePlus /> Insert
      </Button>
      <Button
        variant={notes.sourceMode ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => notes.setSourceMode(!notes.sourceMode)}
      >
        <Code2 /> Source
      </Button>
    </div>
  )
}

export function ChecklistWidget() {
  const { assignment, module, refetch } = useAssignmentData()
  return (
    <AssignmentChecklist assignmentId={assignment.id} todos={assignment.todos} color={module?.color} onChanged={refetch} />
  )
}

export function RevisionPlanWidget() {
  const { assignment, module } = useAssignmentData()
  return <RevisionPlan exam={assignment} color={module?.color} />
}

export function FilesWidget() {
  const { assignment, refetch } = useAssignmentData()
  return (
    <AttachmentEmbeds
      attachments={assignment.attachments}
      upload={(file) => uploadAssignmentAttachment(assignment.id, file)}
      onChanged={refetch}
    />
  )
}

/**
 * What the widgets about the assignment's covered topics show when it covers none: a prompt that
 * opens Settings, where they're picked.
 */
export function NoCoveredTopics() {
  const { openSettings } = useAssignmentData()
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-muted-foreground">This shows the topics the assignment covers, and it doesn’t cover any yet.</p>
      <Button size="sm" variant="outline" onClick={openSettings}>
        <ListChecks /> Pick the topics this covers
      </Button>
    </div>
  )
}

/** Study all: the due cards across every covered topic. */
export function FlashcardsAction() {
  const { assignment, module, refetchModule } = useAssignmentData()
  if (!module || assignment.covered_submodules.length === 0) return null
  return (
    <StudySession
      scope={{ submoduleIds: assignment.covered_submodules.map((s) => s.id) }}
      title={assignment.title}
      color={module.color}
      onFinished={refetchModule}
    />
  )
}

/**
 * The cards for each covered topic (`TopicCardList`), including topics with none so the gaps show,
 * and the due total across them.
 */
export function FlashcardsWidget() {
  const { assignment, module, refetchModule } = useAssignmentData()
  const [browsing, setBrowsing] = useState<{ topic: number; startNew: boolean } | null>(null)
  const covered = assignment.covered_submodules
  const rows = useMemo(
    () => (module ? cardsByTopic(covered, module.flashcards, { loose: false, includeEmpty: true }) : []),
    [covered, module],
  )

  if (covered.length === 0) return <NoCoveredTopics />
  if (!module) return <Skeleton className="h-28 w-full" />

  const now = new Date()
  const totalDue = rows.reduce((sum, r) => sum + r.cards.filter((c) => isDue(c, now)).length, 0)

  return (
    <>
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm tabular-nums">
          {module.flashcards_paused && (
            <Badge variant="outline" title="Paused in Module settings: these cards don't come due on the Overview">
              Paused
            </Badge>
          )}
          {totalDue > 0 ? `${totalDue} due across covered topics` : 'All caught up'}
        </p>
        <TopicCardList
          rows={rows}
          moduleId={module.id}
          color={module.color}
          onStudied={refetchModule}
          // Covered topics only, so there's no "No topic" row (null).
          onEdit={(topic, startNew) => topic !== null && setBrowsing({ topic, startNew })}
        />
      </div>
      <FlashcardBrowser
        open={browsing !== null}
        onOpenChange={(open) => !open && setBrowsing(null)}
        moduleId={module.id}
        topics={module.submodules}
        color={module.color}
        initialTopic={browsing ? `${browsing.topic}` : 'all'}
        startWithNewCard={browsing?.startNew}
        paused={module.flashcards_paused}
        onChanged={refetchModule}
      />
    </>
  )
}

/** A covered-topic widget's body, or `NoCoveredTopics` while the assignment covers none. */
export function CoveredTopicsOnly({ children }: { children: ReactNode }) {
  const { assignment } = useAssignmentData()
  return assignment.covered_submodules.length === 0 ? <NoCoveredTopics /> : children
}

/** Lectures that covered any of the covered topics, newest first, each with those topics. */
export function LecturesWidget() {
  const { assignment, module } = useAssignmentData()
  if (!module) return <Skeleton className="h-24 w-full" />
  const covered = new Set(assignment.covered_submodules.map((s) => s.id))
  const lectures = module.lectures
    .filter((l) => l.submodules.some((s) => covered.has(s.id)))
    .sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime())
  if (lectures.length === 0) return <p className="text-sm text-muted-foreground">No lectures linked to these topics yet.</p>
  return (
    <ul className="divide-y">
      {lectures.map((l) => (
        <LectureRow key={l.id} lecture={l} color={module.color}>
          <ul className="mt-1 flex flex-wrap gap-1">
            {l.submodules
              .filter((s) => covered.has(s.id))
              .map((s) => (
                <li
                  key={s.id}
                  className="rounded-full border px-2 py-px text-xs text-muted-foreground"
                  style={{ borderColor: `${module.color}66` }}
                >
                  {s.title}
                </li>
              ))}
          </ul>
        </LectureRow>
      ))}
    </ul>
  )
}

/**
 * What this assignment needs for the module to finish on its target (the module page's Grade
 * breakdown target, shared): the average still needed across everything ungraded, this included,
 * or, once it's graded, its score and what the module now needs.
 */
export function GradeTargetWidget() {
  const { assignment, module } = useAssignmentData()
  if (!module) return <Skeleton className="h-24 w-full" />
  return <GradeTargetBody key={module.id} assignmentId={assignment.id} moduleId={module.id} assignments={module.assignments} />
}

function GradeTargetBody({
  assignmentId,
  moduleId,
  assignments,
}: {
  assignmentId: number
  moduleId: number
  assignments: Assignment[]
}) {
  const [target, setTarget] = useModuleGradeTarget(moduleId)
  // The module's copy, so it matches the outlook; the page's own copy can be a refetch ahead.
  const self = assignments.find((a) => a.id === assignmentId)
  const outlook = targetOutlook(assignments, target)
  const score = self ? assignmentScore(self) : null

  let headline: string
  if (score !== null) headline = `You got ${Math.round(score * 100)}%`
  else if (outlook.kind === 'needs') headline = `You need ${Math.ceil(outlook.needed)}% on this`
  else if (outlook.kind === 'secured') headline = 'Target secured'
  else if (outlook.kind === 'unreachable') headline = 'Out of reach'
  else headline = outlookText(outlook)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-2xl font-semibold tabular-nums">{headline}</p>
      <p className="text-sm text-muted-foreground">
        {self ? `Worth ${self.weight_percent}% of the module. ` : ''}
        {score === null
          ? outlook.kind === 'needs'
            ? `That's the average needed across the ${outlook.remainingWeight}% of the grade still to be marked, this included.`
            : outlook.kind === 'unreachable'
              ? `It would need ${Math.ceil(outlook.needed)}% across everything left.`
              : outlook.kind === 'secured'
                ? 'The module is on target whatever this scores.'
                : ''
          : `The module: ${outlookText(outlook).replace(/^./, (c) => c.toLowerCase())}.`}
      </p>
      <div className="mt-auto flex items-center gap-2 border-t pt-2 text-sm">
        <label htmlFor={`assignment-grade-target-${assignmentId}`} className="text-muted-foreground">
          Module target
        </label>
        <Input
          id={`assignment-grade-target-${assignmentId}`}
          type="number"
          min={1}
          max={100}
          defaultValue={target}
          onChange={(e) => setTarget(e.target.value)}
          className="h-7 w-16 tabular-nums"
        />
        <span className="text-muted-foreground">%</span>
      </div>
    </div>
  )
}

/**
 * The assignment's description, edited in place and saved on blur. While it's placed, the header
 * leaves its clamped copy of the description out.
 */
export function BriefWidget() {
  const { assignment, refetch } = useAssignmentData()
  const sample = useSampleData()
  return (
    <NotepadArea
      key={assignment.id}
      value={assignment.description ?? ''}
      placeholder="Paste the brief, or the question you’re answering…"
      onSave={async (content) => {
        if (sample) return
        // Saved as typed, not trimmed: an autosave mid-sentence would otherwise eat the trailing space.
        await updateAssignment(assignment.id, { description: content.trim() ? content : null })
        await refetch()
      }}
    />
  )
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
}

/** The Checklist widget's add field, if it's on the board. */
function focusNewStep() {
  document.querySelector<HTMLInputElement>('input[aria-label="New step"]')?.focus()
}

/**
 * Time left against work left: coursework's unticked steps as a daily pace, an exam's revision
 * sessions still to do (`lib/timeBudget.ts`).
 */
export function TimeBudgetWidget() {
  const { assignment } = useAssignmentData()
  return assignment.kind === 'exam' ? <ExamBudget exam={assignment} /> : <CourseworkBudget assignment={assignment} />
}

function BudgetLines({ headline, detail, children }: { headline: string; detail?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <p className="text-2xl font-semibold tabular-nums">{headline}</p>
      {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
      {children}
    </div>
  )
}

function CourseworkBudget({ assignment }: { assignment: Assignment }) {
  const [now] = useState(() => new Date())
  const budget = stepBudget(assignment.due_at, assignment.todos, now)
  switch (budget.kind) {
    case 'noDueDate':
      return <BudgetLines headline="No due date" detail="Set one in Settings to get a daily pace." />
    case 'passed':
      return <BudgetLines headline="Due date passed" />
    case 'noSteps':
      return (
        <BudgetLines headline={`${plural(budget.daysLeft, 'day')} left`}>
          <Button size="sm" variant="outline" onClick={focusNewStep}>
            <ListChecks /> Break the work into steps to get a daily pace
          </Button>
        </BudgetLines>
      )
    case 'allDone':
      return <BudgetLines headline={`${plural(budget.daysLeft, 'day')} left`} detail="Every step is done." />
    case 'today':
      return (
        <BudgetLines
          headline={`${plural(budget.stepsLeft, 'step')} left today`}
          detail={`Due in ${plural(budget.hoursLeft, 'hour')}.`}
        />
      )
    case 'pace':
      return (
        <BudgetLines
          headline={`≈ ${plural(budget.perDay, 'step')} a day`}
          detail={`${plural(budget.stepsLeft, 'step')} left over ${plural(budget.daysLeft, 'day')}.`}
        />
      )
  }
}

function ExamBudget({ exam }: { exam: Assignment }) {
  const { refetch } = useAssignmentData()
  const sample = useSampleData()
  const [now] = useState(() => new Date())
  const [planOpen, setPlanOpen] = useState(false)
  const sessions = useApiQuery(withSample(sample, queryKeys.revisionSessions({ assignmentId: exam.id })), () =>
    sample
      ? Promise.resolve(sample.revisionSessions.filter((s) => s.assignment_id === exam.id))
      : listRevisionSessions({ assignmentId: exam.id }),
  )
  if (!sessions.data) return <Skeleton className="h-16 w-full" />
  const budget = sessionBudget(exam.due_at, sessions.data, now)
  switch (budget.kind) {
    case 'noDueDate':
      return <BudgetLines headline="No exam date" detail="Set one in Settings to plan revision." />
    case 'passed':
      return <BudgetLines headline="Exam started" />
    case 'noPlan':
      return (
        <BudgetLines headline={`${plural(budget.daysLeft, 'day')} left`} detail="No revision planned yet.">
          <Button size="sm" onClick={() => setPlanOpen(true)}>
            <CalendarPlus /> Plan revision
          </Button>
          {exam.due_at && (
            <PlanRevisionDialog
              exam={{ ...exam, due_at: exam.due_at }}
              open={planOpen}
              onOpenChange={setPlanOpen}
              onPlanned={() => void Promise.all([sessions.refetch(), refetch()])}
            />
          )}
        </BudgetLines>
      )
    case 'sessions':
      return (
        <BudgetLines
          headline={`${plural(budget.left, 'session')} left`}
          detail={
            `${budget.total - budget.left} of ${budget.total} done, ${plural(budget.daysLeft, 'day')} to go.` +
            (budget.next ? ` Next: ${formatWhen(budget.next)}.` : '')
          }
        />
      )
  }
}

/**
 * The notes' word count (`lib/wordCount.ts`), live as you type, against the coursework's word limit:
 * amber in the last 10% before it, red over it.
 */
export function WordCountWidget() {
  const { assignment, notes, openSettings } = useAssignmentData()
  const count = useMemo(() => countWords(notes.value), [notes.value])
  const limit = assignment.word_limit
  if (limit === null) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-2xl font-semibold tabular-nums">{plural(count, 'word')}</p>
        <Button size="sm" variant="outline" onClick={openSettings}>
          <SettingsIcon /> Set a limit in Settings
        </Button>
      </div>
    )
  }
  const state = wordLimitState(count, limit)
  const tone = { fine: 'bg-primary', near: 'bg-amber-500', over: 'bg-destructive' }[state]
  return (
    <div className="flex flex-col gap-2">
      <p className="tabular-nums">
        <span className={cn('text-2xl font-semibold', state === 'over' && 'text-destructive')}>
          {count.toLocaleString()}
        </span>
        <span className="text-muted-foreground"> / {limit.toLocaleString()} words</span>
      </p>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Words used of the limit"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={count}
      >
        <div className={cn('h-full rounded-full transition-[width]', tone)} style={{ width: `${Math.min(100, (count / limit) * 100)}%` }} />
      </div>
      <p className={cn('text-sm', state === 'over' ? 'text-destructive' : 'text-muted-foreground')}>
        {state === 'over' ? `${(count - limit).toLocaleString()} over the limit` : `${(limit - count).toLocaleString()} left`}
      </p>
    </div>
  )
}
