import { createContext, useContext, type RefObject } from 'react'

import type { MarkdownEditorHandle } from '@/components/MarkdownEditor'
import type { AppSettings, Assignment, Attachment, ModuleDetail } from '@/lib/api'

/** The notes being edited: kept by the page, so they outlive the Notes widget's remounts. */
export interface AssignmentNotes {
  value: string
  onChange: (value: string) => void
  /** Saves the notes if they changed (on blur, commit, and before navigating away). */
  save: () => Promise<void>
  /** Uploads a pasted or dropped file, resolving once the Assignment lists it. */
  upload: (file: File) => Promise<Attachment>
  navigateWikilink: (title: string) => Promise<void>
  sourceMode: boolean
  setSourceMode: (on: boolean) => void
}

/** What AssignmentPage fetches once and every assignment widget can read. */
export interface AssignmentData {
  assignment: Assignment
  /** Null until it loads; widgets fall back to neutral colours. */
  module: ModuleDetail | null
  appSettings: AppSettings | null
  refetch: () => Promise<void>
  /** Refetches the module: its flashcards' counts after studying or editing cards. */
  refetchModule: () => Promise<void>
  /** Opens AssignmentSettingsDialog, e.g. to pick the topics this covers. */
  openSettings: () => void
  notes: AssignmentNotes
  /** The Notes widget's editor, for its header's Insert. */
  editorRef: RefObject<MarkdownEditorHandle | null>
}

export const AssignmentContext = createContext<AssignmentData | null>(null)

export function useAssignmentData(): AssignmentData {
  const value = useContext(AssignmentContext)
  if (value === null) throw new Error('useAssignmentData must be used inside AssignmentContext')
  return value
}
