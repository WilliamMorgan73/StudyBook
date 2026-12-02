import { useMemo, useState } from 'react'

import {
  addableWidgets,
  addWidget,
  boardRows,
  canAddWidget,
  DASHBOARD_ROWS,
  fitToBoard,
  layoutBottom,
  normalizeLayout,
  removeWidget,
  sameLayout,
  type Board,
  type LayoutItem,
} from '@/lib/dashboardLayout'

/** What a board saves: null for either means the board's default (so it keeps tracking it). */
export interface SavedBoard<Id extends string> {
  layout: LayoutItem<Id>[] | null
  scroll: boolean | null
}

export interface LayoutEditor<Id extends string> {
  board: Board<Id>
  /** The layout to show: the draft while editing, else the saved one. */
  layout: LayoutItem<Id>[]
  /** Whether the board grows downwards and scrolls (#106): the draft's while editing, else the saved one. */
  scroll: boolean
  /** The board's height in rows (`boardRows(scroll)`). */
  rows: number
  editing: boolean
  /** Widget types "Add widget" offers. */
  addable: Id[]
  saving: boolean
  saveError: string | null
  start: () => void
  cancel: () => void
  reset: () => void
  add: (type: Id) => void
  /** Removes one widget, by instance id. */
  remove: (id: string) => void
  canAdd: (type: Id) => boolean
  /** The grid's `onLayoutChange` while editing. */
  setDraft: (layout: LayoutItem<Id>[]) => void
  /**
   * Turns scrolling on or off in the draft; off squeezes the layout back onto one screen, and is
   * ignored when it can't fit there (`canStopScrolling`).
   */
  setScroll: (scroll: boolean) => void
  /** Whether the layout can be squeezed onto one screen: false with more widgets than fit at their smallest. */
  canStopScrolling: boolean
  save: () => Promise<void>
}

interface Draft<Id extends string> {
  layout: LayoutItem<Id>[]
  scroll: boolean
}

/**
 * Edit mode for a dashboard board. `storedLayout` is the layout as saved (anything; it goes
 * through `normalizeLayout`) and `storedScroll` whether it scrolls (null: the board's default).
 * `persist` saves both, each null when it matches the board's default.
 */
export function useLayoutEditor<Id extends string>(
  board: Board<Id>,
  storedLayout: unknown,
  storedScroll: boolean | null,
  persist: (saved: SavedBoard<Id>) => Promise<void>,
): LayoutEditor<Id> {
  // What's being edited; null when not in edit mode.
  const [draft, setDraftState] = useState<Draft<Id> | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const savedScroll = storedScroll ?? board.defaultScroll
  const savedLayout = useMemo(
    () => normalizeLayout(board, storedLayout, boardRows(savedScroll)),
    [board, storedLayout, savedScroll],
  )
  const layout = draft?.layout ?? savedLayout
  const scroll = draft?.scroll ?? savedScroll
  const rows = boardRows(scroll)
  const current = (): Draft<Id> => draft ?? { layout: savedLayout, scroll: savedScroll }
  const fitted = useMemo(() => fitToBoard(board, layout, DASHBOARD_ROWS), [board, layout])
  const canStopScrolling = layoutBottom(fitted) <= DASHBOARD_ROWS

  async function save() {
    if (draft === null) return
    setSaving(true)
    setSaveError(null)
    try {
      await persist({
        layout: sameLayout(draft.layout, board.defaultLayout) ? null : draft.layout,
        scroll: draft.scroll === board.defaultScroll ? null : draft.scroll,
      })
      setDraftState(null)
    } catch {
      setSaveError("Couldn't save the layout.")
    } finally {
      setSaving(false)
    }
  }

  return {
    board,
    layout,
    scroll,
    rows,
    editing: draft !== null,
    addable: addableWidgets(board, layout),
    saving,
    saveError,
    start: () => {
      setSaveError(null)
      setDraftState({ layout: savedLayout, scroll: savedScroll })
    },
    cancel: () => setDraftState(null),
    reset: () => setDraftState({ layout: board.defaultLayout, scroll: board.defaultScroll }),
    add: (type) => {
      const { layout: from, scroll: on } = current()
      setDraftState({ layout: addWidget(board, from, type, boardRows(on)), scroll: on })
    },
    remove: (id) => {
      const { layout: from, scroll: on } = current()
      setDraftState({ layout: removeWidget(from, id), scroll: on })
    },
    canAdd: (type) => canAddWidget(board, layout, type, rows),
    setDraft: (next) => setDraftState({ layout: next, scroll: current().scroll }),
    setScroll: (on) => {
      if (on) setDraftState({ layout: current().layout, scroll: true })
      else if (canStopScrolling) setDraftState({ layout: fitted, scroll: false })
    },
    canStopScrolling,
    save,
  }
}
