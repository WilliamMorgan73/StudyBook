import type { Attachment, AttachmentKind } from '@/lib/api'

/** How a topic's material pane (#149) was last left, remembered per topic in `localStorage`. */
export type MaterialPaneState = {
  open: boolean
  /** The file shown; null (or one that's gone) falls back to the topic's first file. */
  attachmentId: number | null
  /** The file itself, or its extracted text (where text can be copied into the notes). */
  view: MaterialView
  /** Which side of the notes the material sits on. */
  side: 'left' | 'right'
  /** The material pane's share of the width, in percent. */
  size: number
}

export type MaterialView = 'file' | 'text'

const STORAGE_PREFIX = 'studybook:material:'
export const DEFAULT_MATERIAL_SIZE = 45
export const MIN_MATERIAL_SIZE = 20
export const MAX_MATERIAL_SIZE = 80

export const DEFAULT_MATERIAL_PANE: MaterialPaneState = {
  open: false,
  attachmentId: null,
  view: 'file',
  side: 'left',
  size: DEFAULT_MATERIAL_SIZE,
}

/** Kinds the browser can show as the file itself (PDF viewer, image, player); the rest open in a new tab or as text. */
export function isViewable(kind: AttachmentKind): boolean {
  return kind === 'pdf' || kind === 'image' || kind === 'video' || kind === 'audio'
}

/** Slides can't render in the browser, so they open on their text. */
export function defaultView(kind: AttachmentKind): MaterialView {
  return kind === 'pptx' ? 'text' : 'file'
}

/** The view to actually show: text only if the file has some, the file only if it can render. */
export function effectiveView(attachment: Attachment, view: MaterialView): MaterialView {
  if (view === 'text' && attachment.text_extractable) return 'text'
  if (view === 'file' && isViewable(attachment.kind)) return 'file'
  return attachment.text_extractable ? 'text' : 'file'
}

/** The chosen file if it still exists, else the first; null when the topic has none. */
export function pickAttachment(attachments: readonly Attachment[], id: number | null): Attachment | null {
  return attachments.find((a) => a.id === id) ?? attachments[0] ?? null
}

function clampSize(size: unknown): number {
  if (typeof size !== 'number' || !Number.isFinite(size)) return DEFAULT_MATERIAL_SIZE
  return Math.min(MAX_MATERIAL_SIZE, Math.max(MIN_MATERIAL_SIZE, size))
}

export function loadMaterialPane(submoduleId: number): MaterialPaneState {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + submoduleId)
    if (!raw) return DEFAULT_MATERIAL_PANE
    const parsed = JSON.parse(raw) as Partial<MaterialPaneState>
    return {
      open: parsed.open === true,
      attachmentId: typeof parsed.attachmentId === 'number' ? parsed.attachmentId : null,
      view: parsed.view === 'text' ? 'text' : 'file',
      side: parsed.side === 'right' ? 'right' : 'left',
      size: clampSize(parsed.size),
    }
  } catch {
    return DEFAULT_MATERIAL_PANE
  }
}

export function saveMaterialPane(submoduleId: number, state: MaterialPaneState) {
  try {
    localStorage.setItem(STORAGE_PREFIX + submoduleId, JSON.stringify(state))
  } catch {
    // Storage full or blocked: the pane just won't be remembered.
  }
}
