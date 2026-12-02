// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Attachment } from '@/lib/api'
import { DEFAULT_MATERIAL_PANE, type MaterialPaneState } from '@/lib/materialPane'
import { renderWithQuery } from '@/test/renderWithQuery'

import { MaterialPane } from './MaterialPane'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAttachmentExtractedText: vi.fn(async () => ({ markdown: 'Dijkstra finds shortest paths.', near_empty: false })),
}))

function attachment(overrides: Partial<Attachment>): Attachment {
  return {
    id: 1,
    submodule_id: 4,
    assignment_id: null,
    kind: 'pdf',
    filename: 'lecture.pdf',
    file_path: 'uploads/submodules/4/a.pdf',
    url: '/uploads/submodules/4/a.pdf',
    uploaded_at: '2026-10-01T09:00:00',
    size_bytes: 1000,
    text_extractable: true,
    ...overrides,
  }
}

const PDF = attachment({})
const SLIDES = attachment({ id: 2, kind: 'pptx', filename: 'slides.pptx', url: '/uploads/submodules/4/b.pptx' })

function renderPane(state: Partial<MaterialPaneState>, extra: { onInsert?: (text: string) => void } = {}) {
  const onStateChange = vi.fn()
  renderWithQuery(
    <MaterialPane
      attachments={[PDF, SLIDES]}
      state={{ ...DEFAULT_MATERIAL_PANE, open: true, ...state }}
      onStateChange={onStateChange}
      onInsert={extra.onInsert ?? (() => {})}
      upload={async () => PDF}
      onClose={() => {}}
    />,
  )
  return { onStateChange }
}

describe('MaterialPane', () => {
  afterEach(cleanup)

  it('shows a PDF in the browser viewer', () => {
    renderPane({ attachmentId: 1 })
    expect(document.querySelector('iframe')?.getAttribute('src')).toBe('/uploads/submodules/4/a.pdf#view=FitH&navpanes=0')
  })

  it('shows slides as their extracted text, with no File view', async () => {
    renderPane({ attachmentId: 2, view: 'file' })
    expect(await screen.findByText('Dijkstra finds shortest paths.')).not.toBeNull()
    expect(document.querySelector('iframe')).toBeNull()
    expect(screen.queryByRole('button', { name: 'File' })).toBeNull()
  })

  it('swaps sides', () => {
    const { onStateChange } = renderPane({ attachmentId: 1, side: 'left' })
    fireEvent.click(screen.getByRole('button', { name: 'Swap sides' }))
    expect(onStateChange).toHaveBeenCalledWith({ side: 'right' })
  })

  it('copies the selected text into the notes', async () => {
    const onInsert = vi.fn()
    renderPane({ attachmentId: 1, view: 'text' }, { onInsert })
    const text = await screen.findByText('Dijkstra finds shortest paths.')
    const button = screen.getByRole('button', { name: /copy into notes/i })
    expect((button as HTMLButtonElement).disabled).toBe(true)

    const range = document.createRange()
    range.selectNodeContents(text)
    document.getSelection()!.removeAllRanges()
    document.getSelection()!.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))

    await vi.waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(button)
    expect(onInsert).toHaveBeenCalledWith('Dijkstra finds shortest paths.')
  })
})
