import { ArrowLeft, FileX, RotateCcw, Settings as SettingsIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { AssignmentCompletion } from '@/components/AssignmentCompletion'
import { AssignmentSettingsDialog } from '@/components/AssignmentSettingsDialog'
import { Countdown } from '@/components/Countdown'
import { AssignmentContext, type AssignmentData } from '@/components/dashboard/assignmentContext'
import { ASSIGNMENT_WIDGET_CONTENT } from '@/components/dashboard/assignmentWidgetContent'
import { Board } from '@/components/dashboard/Board'
import { LayoutEditControls } from '@/components/dashboard/LayoutEditControls'
import { useLayoutEditor } from '@/components/dashboard/useLayoutEditor'
import { AssignmentWidgetPreview } from '@/components/dashboard/WidgetPreview'
import { ErrorState } from '@/components/ErrorState'
import type { MarkdownEditorHandle } from '@/components/MarkdownEditor'
import { PageHeader } from '@/components/PageHeader'
import { RevisionSessionFromUrl } from '@/components/RevisionPlan'
import { ServerOfflineState } from '@/components/ServerOfflineState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  getAssignment,
  getModule,
  isNotFound,
  resolveWikilink,
  updateAssignment,
  uploadAssignmentAttachment,
  type AppSettings,
  type Assignment,
  type ModuleDetail,
} from '@/lib/api'
import { assignmentBoard } from '@/lib/assignmentLayout'
import { MODULE_COLOR_SWATCHES } from '@/lib/colors'
import { examEndsAt } from '@/lib/exam'
import { queryKeys, useApiQuery, useAppSettings } from '@/lib/queries'

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatTime(date: Date) {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** "Exam Jun 1, 2026, 9:00 AM – 11:00 AM · Sports Hall": an exam's `due_at` is its start time. */
function formatExamWhen(startsAt: string, durationMinutes: number | null, location: string | null) {
  const end = examEndsAt(startsAt, durationMinutes)
  return (
    `Exam ${formatDate(startsAt)}, ${formatTime(new Date(startsAt))}` +
    (end ? ` – ${formatTime(end)}` : '') +
    (location ? ` · ${location}` : '')
  )
}

export function AssignmentPage() {
  const { moduleId, assignmentId } = useParams()
  const id = Number(assignmentId)
  const { data: assignment, error, loading, refetch } = useApiQuery(queryKeys.assignment(id), () => getAssignment(id))
  const { data: module, refetch: refetchModule } = useApiQuery(queryKeys.module(Number(moduleId)), () =>
    getModule(Number(moduleId)),
  )
  const { data: appSettings, refetch: refetchAppSettings } = useAppSettings()

  if (loading && !assignment) {
    return (
      <div className="space-y-4 px-8 py-8">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  // Not loading and no data means the first load failed; a failed refresh keeps the data.
  if (!assignment) {
    const parentUrl = moduleId ? `/modules/${moduleId}` : '/'
    const parentLabel = module?.name ?? 'Module'
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <PageHeader
          left={
            <Link to={parentUrl} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" />
              <span>{parentLabel}</span>
            </Link>
          }
        />
        <div className="flex flex-1 items-center justify-center p-6">
          {isNotFound(error) ? (
            <ErrorState
              icon={FileX}
              iconVariant="muted"
              badge="404"
              title="Assignment not found"
              description="We couldn't find this assignment or exam. It may have been deleted or the link is invalid."
              primaryAction={{
                label: `Back to ${parentLabel}`,
                to: parentUrl,
                icon: ArrowLeft,
              }}
              secondaryAction={{
                label: 'Try again',
                onClick: refetch,
                icon: RotateCcw,
              }}
            />
          ) : (
            <ServerOfflineState onRetry={() => Promise.all([refetch(), refetchModule(), refetchAppSettings()])} />
          )}
        </div>
      </div>
    )
  }

  // Keyed by id so another Assignment gets a fresh view, its editor seeded from those notes;
  // refetches of this one (ticking a step, uploading a file) keep the view and unsaved typing.
  return (
    <AssignmentView
      key={assignment.id}
      assignment={assignment}
      module={module}
      appSettings={appSettings}
      refetch={refetch}
      refetchModule={refetchModule}
    />
  )
}

function AssignmentView({
  assignment,
  module,
  appSettings,
  refetch,
  refetchModule,
}: {
  assignment: Assignment
  module: ModuleDetail | null
  appSettings: AppSettings | null
  refetch: () => Promise<void>
  refetchModule: () => Promise<void>
}) {
  const { moduleId } = useParams()
  const navigate = useNavigate()
  const id = assignment.id

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sourceMode, setSourceMode] = useState(false)
  const editorRef = useRef<MarkdownEditorHandle>(null)

  const [notes, setNotes] = useState(assignment.notes_markdown)
  // Mirrors `notes` for saveNotes: the editor can ask for a save straight after an edit
  // (onCommit), before a re-render would give saveNotes's closure the new value.
  const notesRef = useRef(assignment.notes_markdown)

  function updateNotes(value: string) {
    notesRef.current = value
    setNotes(value)
  }

  const board = useMemo(() => assignmentBoard(assignment.kind), [assignment.kind])
  const editor = useLayoutEditor(
    board,
    assignment.dashboard_layout ?? null,
    assignment.dashboard_scroll ?? null,
    async ({ layout, scroll }) => {
      await updateAssignment(id, { dashboard_layout: layout, dashboard_scroll: scroll })
      await refetch()
    },
  )
  const { editing } = editor
  // The Brief widget shows the description in full, so the header leaves its clamped copy out.
  const briefPlaced = editor.layout.some((item) => item.type === 'brief')

  const overdue =
    assignment.status !== 'graded' && assignment.due_at !== null && new Date(assignment.due_at) < new Date()
  const isExam = assignment.kind === 'exam'

  async function saveNotes() {
    const latest = notesRef.current
    if (latest !== assignment.notes_markdown) {
      await updateAssignment(id, { notes_markdown: latest })
      refetch()
    }
  }

  // Resolves once the refetched Assignment lists the new Attachment, so an embed of it renders
  // straight away instead of as "missing".
  async function uploadToNotes(file: File) {
    const attachment = await uploadAssignmentAttachment(id, file)
    await refetch()
    return attachment
  }

  async function handleNavigateWikilink(title: string) {
    try {
      const target = await resolveWikilink(title, assignment.module_id)
      // Cmd/Ctrl+click navigates without a DOM blur, so flush edits before the route swap unmounts us.
      await saveNotes()
      navigate(`/modules/${target.module_id}/submodules/${target.id}`)
    } catch {
      // Unresolved link: nothing to navigate to.
    }
  }

  const data: AssignmentData = {
    assignment,
    module,
    appSettings,
    refetch,
    refetchModule,
    openSettings: () => setSettingsOpen(true),
    notes: {
      value: notes,
      onChange: updateNotes,
      save: saveNotes,
      upload: uploadToNotes,
      navigateWikilink: handleNavigateWikilink,
      sourceMode,
      setSourceMode,
    },
    editorRef,
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        left={
          // While editing, Tab sticks to the layout controls (finish or cancel the edit to leave).
          <Link
            to={`/modules/${moduleId}`}
            tabIndex={editing ? -1 : undefined}
            aria-label={`Back to ${module?.name ?? 'module'}`}
            className="inline-flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate">{module?.name}</span>
          </Link>
        }
        right={
          <LayoutEditControls
            editor={editor}
            menuLabel={isExam ? 'Add to this exam' : 'Add to this assignment'}
            renderPreview={(type) => (
              <AssignmentWidgetPreview
                type={type}
                kind={assignment.kind}
                accent={module?.color ?? MODULE_COLOR_SWATCHES[0]}
                settings={appSettings}
              />
            )}
          >
            <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}>
              <SettingsIcon /> Settings
            </Button>
          </LayoutEditControls>
        }
      />

      <div className="shrink-0 border-b" style={{ backgroundColor: module ? `${module.color}1f` : undefined }}>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3 px-6 pt-4 pb-4">
          <div className="min-w-0 flex-1 basis-96">
            <h1 className="text-2xl font-semibold text-balance">{assignment.title}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              <span className={overdue ? 'font-medium text-destructive' : ''}>
                {!assignment.due_at
                  ? 'No due date'
                  : isExam
                    ? formatExamWhen(assignment.due_at, assignment.duration_minutes, assignment.location)
                    : `Due ${formatDate(assignment.due_at)}`}
              </span>
              {`, worth ${assignment.weight_percent}% of the grade`}
            </p>
            {assignment.description && !briefPlaced && (
              // Clamped so a long brief can't push the notes down; the full text is on hover.
              <p
                className="mt-2 line-clamp-2 max-w-prose text-sm text-pretty text-foreground/80"
                title={assignment.description}
              >
                {assignment.description}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-8 text-right">
            {/* Slides over as the completion controls beside it change width. */}
            <motion.div layout="position" transition={{ duration: 0.2 }}>
              <Countdown
                target={assignment.due_at}
                noneLabel="No due date"
                arrivedLabel={isExam ? 'Exam started' : 'Due now'}
              />
            </motion.div>
            <AssignmentCompletion assignment={assignment} onChanged={refetch} />
          </div>
        </div>

        {assignment.covered_submodules.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-6 pb-4">
            <h2 className="text-sm text-muted-foreground">Covers</h2>
            <ul className="flex flex-wrap gap-1.5">
              {assignment.covered_submodules.map((s) => (
                <li key={s.id}>
                  <Link
                    to={`/modules/${moduleId}/submodules/${s.id}`}
                    className="inline-block rounded-full border bg-background/70 px-3 py-0.5 text-sm transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    style={module ? { borderColor: `${module.color}66` } : undefined}
                  >
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 px-6 py-4">
        <AssignmentContext value={data}>
          <Board editor={editor} content={ASSIGNMENT_WIDGET_CONTENT} emptyMessage="This page is empty." slotOffset={1} />
        </AssignmentContext>
      </div>

      <RevisionSessionFromUrl />
      <AssignmentSettingsDialog
        moduleId={Number(moduleId)}
        assignment={assignment}
        submodules={module?.submodules ?? []}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onChanged={refetch}
      />
    </div>
  )
}
