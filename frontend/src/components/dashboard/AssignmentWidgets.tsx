import { Code2, ListChecks, SquarePlus } from 'lucide-react'
import { useMemo, useState } from 'react'

import { AssignmentChecklist } from '@/components/AssignmentChecklist'
import { AttachmentEmbeds } from '@/components/AttachmentEmbeds'
import { useAssignmentData } from '@/components/dashboard/assignmentContext'
import { FlashcardBrowser } from '@/components/flashcards/FlashcardBrowser'
import { TopicCardList } from '@/components/flashcards/TopicCardList'
import { MarkdownEditor } from '@/components/MarkdownEditor'
import { RevisionPlan } from '@/components/RevisionPlan'
import { StudySession } from '@/components/StudySession'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { uploadAssignmentAttachment } from '@/lib/api'
import { cardsByTopic, isDue } from '@/lib/flashcards'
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
