import { Code2, SquarePlus } from 'lucide-react'

import { AssignmentChecklist } from '@/components/AssignmentChecklist'
import { AttachmentEmbeds } from '@/components/AttachmentEmbeds'
import { useAssignmentData } from '@/components/dashboard/assignmentContext'
import { MarkdownEditor } from '@/components/MarkdownEditor'
import { RevisionPlan } from '@/components/RevisionPlan'
import { Button } from '@/components/ui/button'
import { uploadAssignmentAttachment } from '@/lib/api'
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
