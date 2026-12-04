// Autosave for note-like text (#181): topic notes, assignment notes, the notepads and the brief. Edits are
// saved `AUTOSAVE_DELAY_MS` after typing stops, on `flush()` (blur, before navigating), on unmount, and by
// `flushAllSaves()` when the page is hidden or the desktop window closes (`lib/saveOnExit.ts`). Any new
// field a student writes more than a line in should use this rather than saving on blur.

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ApiError } from '@/lib/api'

export const AUTOSAVE_DELAY_MS = 1000
export const AUTOSAVE_RETRY_MS = 5000
const FAILED_TOAST_ID = 'autosave-failed'

// Every mounted autosave's flush, and every save still in flight (including ones from unmounted editors).
const flushers = new Set<() => Promise<void>>()
const inFlight = new Set<Promise<void>>()

/** Saves every unsaved edit now and resolves once they've all settled. */
export async function flushAllSaves(): Promise<void> {
  await Promise.all([...flushers].map((flush) => flush()))
  await Promise.all([...inFlight])
}

export interface Autosave {
  /** The text to show: the local edits, else `value`. */
  text: string
  onChange: (text: string) => void
  /** Saves any unsaved edits now. Never rejects; a failure shows a toast and retries. */
  flush: () => Promise<void>
}

/**
 * `value` is the text as the server has it. A new `value` (a refetch) replaces the shown text only
 * when there are no unsaved edits, so a refetch landing mid-typing never overwrites what was typed.
 * Saves run one at a time, in order.
 */
export function useAutosave({
  value,
  save,
  delay = AUTOSAVE_DELAY_MS,
}: {
  value: string
  save: (text: string) => Promise<unknown>
  delay?: number
}): Autosave {
  const [text, setText] = useState(value)
  const latest = useRef(value)
  const saved = useRef(value)
  const saveRef = useRef(save)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const running = useRef<Promise<void> | null>(null)

  useEffect(() => {
    saveRef.current = save
  }, [save])

  useEffect(() => {
    if (latest.current === saved.current) {
      latest.current = value
      saved.current = value
      setText(value)
    } else if (value === latest.current) {
      // The server caught up with the edits (a save's own refetch can land before the save resolves).
      saved.current = value
    }
  }, [value])

  const flush = useCallback(async function flush(): Promise<void> {
    clearTimeout(timer.current)
    while (running.current) await running.current
    if (latest.current === saved.current) return
    const pending = latest.current
    const run = (async () => {
      try {
        await saveRef.current(pending)
        saved.current = pending
        toast.dismiss(FAILED_TOAST_ID)
      } catch (error) {
        // The server refused it (say the topic was deleted): retrying won't help.
        if (error instanceof ApiError && error.status < 500) {
          toast.error(`Couldn’t save your notes: ${error.message}`, { id: FAILED_TOAST_ID })
          saved.current = pending // don't ask again on every flush
          return
        }
        // Offline or the server failed: keep the edits and try again (even after unmounting).
        toast.error('Couldn’t save your notes. Retrying…', { id: FAILED_TOAST_ID, duration: Infinity })
        clearTimeout(timer.current)
        timer.current = setTimeout(() => void flush(), AUTOSAVE_RETRY_MS)
      }
    })()
    running.current = run
    inFlight.add(run)
    try {
      await run
    } finally {
      running.current = null
      inFlight.delete(run)
    }
  }, [])

  const onChange = useCallback(
    (next: string) => {
      latest.current = next
      setText(next)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delay)
    },
    [delay, flush],
  )

  useEffect(() => {
    flushers.add(flush)
    return () => {
      flushers.delete(flush)
      // Leaving the page (or the widget) saves what's left; the save outlives the component.
      void flush()
    }
  }, [flush])

  return { text, onChange, flush }
}
