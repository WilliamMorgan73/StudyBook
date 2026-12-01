// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LayoutEditControls } from '@/components/dashboard/LayoutEditControls'
import type { LayoutEditor } from '@/components/dashboard/useLayoutEditor'
import type { Board, WidgetInfo } from '@/lib/dashboardLayout'

type Id = 'clock' | 'notepad'

const info = (title: string): WidgetInfo => ({ title, description: `${title} widget`, minW: 2, minH: 2, defaultW: 3, defaultH: 3 })
const board: Board<Id> = { widgets: { clock: info('Clock'), notepad: info('Notepad') }, defaultLayout: [] }

function editor(canAdd: (type: Id) => boolean): LayoutEditor<Id> {
  const noop = () => {}
  return {
    board,
    layout: [],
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
    save: async () => {},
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
