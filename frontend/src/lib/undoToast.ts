// "Deleted X · Undo" (#118). Every delete goes through here: the server deletes straight away and
// returns a token that undoes it for a couple of minutes, so the toast (mounted once in App.tsx, outside
// the routes) keeps working after navigating away.

import { toast } from 'sonner'

import { type DeleteResult, undoDelete } from '@/lib/api'

export const UNDO_TOAST_MS = 8000

/**
 * Runs `del` and offers to undo it. `onUndone` runs once everything is back, e.g. to refetch or to go
 * back to the restored page. A failed delete throws, with nothing to undo.
 */
export async function deleteWithUndo({
  label,
  del,
  onUndone,
}: {
  /** "Linear Algebra", shown as `Deleted "Linear Algebra"`. */
  label: string
  del: () => Promise<DeleteResult>
  onUndone?: () => void
}): Promise<void> {
  const { undo_token } = await del()
  toast(`Deleted “${label}”`, {
    duration: UNDO_TOAST_MS,
    action: {
      label: 'Undo',
      onClick: () => void undo(undo_token, label, onUndone),
    },
  })
}

async function undo(token: string, label: string, onUndone?: () => void) {
  try {
    await undoDelete(token)
    toast.success(`Restored “${label}”`)
    onUndone?.()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : `Couldn't restore “${label}”.`)
  }
}
