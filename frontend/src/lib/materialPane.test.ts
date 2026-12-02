// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import type { Attachment, AttachmentKind } from '@/lib/api'
import {
  DEFAULT_MATERIAL_PANE,
  defaultView,
  effectiveView,
  loadMaterialPane,
  MAX_MATERIAL_SIZE,
  pickAttachment,
  saveMaterialPane,
} from '@/lib/materialPane'

function attachment(id: number, kind: AttachmentKind, text_extractable = true): Attachment {
  return {
    id,
    kind,
    text_extractable,
    filename: `file-${id}`,
    file_path: `file-${id}`,
    url: `/uploads/file-${id}`,
    size_bytes: 1000,
    submodule_id: 1,
    assignment_id: null,
    uploaded_at: '2026-12-01T10:00:00',
  }
}

afterEach(() => localStorage.clear())

describe('loadMaterialPane', () => {
  it('defaults when nothing is saved', () => {
    expect(loadMaterialPane(7)).toEqual(DEFAULT_MATERIAL_PANE)
  })

  it('round-trips per topic', () => {
    const state = { open: true, attachmentId: 3, view: 'text' as const, side: 'right' as const, size: 60 }
    saveMaterialPane(7, state)
    expect(loadMaterialPane(7)).toEqual(state)
    expect(loadMaterialPane(8)).toEqual(DEFAULT_MATERIAL_PANE)
  })

  it('tidies bad or corrupt values', () => {
    localStorage.setItem('studybook:material:7', JSON.stringify({ open: 'yes', view: 'x', side: 1, size: 99 }))
    expect(loadMaterialPane(7)).toEqual({ ...DEFAULT_MATERIAL_PANE, size: MAX_MATERIAL_SIZE })
    localStorage.setItem('studybook:material:7', '{not json')
    expect(loadMaterialPane(7)).toEqual(DEFAULT_MATERIAL_PANE)
  })
})

describe('pickAttachment', () => {
  const files = [attachment(1, 'pdf'), attachment(2, 'pptx')]

  it('keeps the chosen file, else falls back to the first', () => {
    expect(pickAttachment(files, 2)?.id).toBe(2)
    expect(pickAttachment(files, 99)?.id).toBe(1)
    expect(pickAttachment(files, null)?.id).toBe(1)
    expect(pickAttachment([], 1)).toBeNull()
  })
})

describe('views', () => {
  it('opens slides on their text and everything else as the file', () => {
    expect(defaultView('pptx')).toBe('text')
    expect(defaultView('pdf')).toBe('file')
  })

  it('only shows a view the file has', () => {
    expect(effectiveView(attachment(1, 'pdf'), 'text')).toBe('text')
    expect(effectiveView(attachment(1, 'pdf', false), 'text')).toBe('file')
    expect(effectiveView(attachment(2, 'pptx'), 'file')).toBe('text')
    expect(effectiveView(attachment(3, 'other', false), 'text')).toBe('file')
  })
})
