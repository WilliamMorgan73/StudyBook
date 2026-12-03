// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { LayoutEditControls } from '@/components/dashboard/LayoutEditControls'
import type { LayoutEditor } from '@/components/dashboard/useLayoutEditor'
import type { Board, WidgetInfo } from '@/lib/dashboardLayout'

type Id = 'clock' | 'notepad'

const info = (title: string): WidgetInfo => ({ title, description: `${title} widget`, minW: 2, minH: 2, defaultW: 3, defaultH: 3 })
const board: Board<Id> = { widgets: { clock: info('Clock'), notepad: info('Notepad') }, defaultLayout: [], defaultScroll: false }

function editor(canAdd: (type: Id) => boolean, overrides: Partial<LayoutEditor<Id>> = {}): LayoutEditor<Id> {
  const noop = () => {}
  return {
    board,
    layout: [],
    scroll: false,
    rows: 14,
    editing: true,
    addable: ['clock', 'notepad'],
    saving: false,
    saveError: null,
    start: noop,
    cancel: noop,
    reset: noop,
    add: noop,
    remove: noop,
    canAdd,
    setDraft: noop,
    setScroll: noop,
    canStopScrolling: true,
    save: async () => {},
    ...overrides,
  }
}

function openMenu(canAdd: (type: Id) => boolean = () => true) {
  render(<LayoutEditControls editor={editor(canAdd)} menuLabel="Add" renderPreview={(type) => <p>preview of {type}</p>} />)
  const trigger = screen.getByRole('button', { name: /add widget/i })
  fireEvent.keyDown(trigger, { key: 'Enter' })
}

describe('Add widget previews', () => {
  afterEach(() => cleanup())

  it('previews the first widget, then whichever the pointer is over', () => {
    openMenu()
    expect(screen.getByText('preview of clock')).not.toBeNull()
    fireEvent.pointerMove(screen.getByRole('menuitem', { name: /notepad/i }))
    expect(screen.getByText('preview of notepad')).not.toBeNull()
  })

  it('follows keyboard focus', () => {
    openMenu()
    fireEvent.focus(screen.getByRole('menuitem', { name: /notepad/i }))
    expect(screen.getByText('preview of notepad')).not.toBeNull()
  })

  it("previews a widget there's no room for", () => {
    openMenu((type) => type !== 'notepad')
    fireEvent.pointerMove(screen.getByRole('menuitem', { name: /notepad/i }))
    expect(screen.getByText('preview of notepad')).not.toBeNull()
  })
})

describe('Grow downwards', () => {
  afterEach(() => cleanup())

  it('shows whether the board scrolls and toggles it', () => {
    const setScroll = vi.fn()
    const { rerender } = render(<LayoutEditControls editor={editor(() => true, { setScroll })} menuLabel="Add" />)
    const toggle = screen.getByRole('button', { name: /grow downwards/i })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(toggle)
    expect(setScroll).toHaveBeenCalledWith(true)

    rerender(<LayoutEditControls editor={editor(() => true, { setScroll, scroll: true, rows: 200 })} menuLabel="Add" />)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(toggle)
    expect(setScroll).toHaveBeenLastCalledWith(false)
  })

  it("can't be turned off while the widgets wouldn't fit on one screen", () => {
    render(<LayoutEditControls editor={editor(() => true, { scroll: true, canStopScrolling: false })} menuLabel="Add" />)
    const toggle = screen.getByRole('button', { name: /grow downwards/i }) as HTMLButtonElement
    expect(toggle.disabled).toBe(true)
    expect(toggle.title).toMatch(/remove some/i)
  })

  it('lets Reset undo a scroll change alone', () => {
    render(<LayoutEditControls editor={editor(() => true, { scroll: true })} menuLabel="Add" />)
    expect((screen.getByRole('button', { name: /reset/i }) as HTMLButtonElement).disabled).toBe(false)
  })
})
