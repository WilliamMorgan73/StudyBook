// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api'
import { AUTOSAVE_DELAY_MS, AUTOSAVE_RETRY_MS, flushAllSaves, useAutosave } from '@/lib/useAutosave'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }))

type Call = { text: string; resolve: () => void; reject: (e: unknown) => void }
// Every controlled save, so each test's leftovers are settled before the next (saves outlive unmounting).
const allCalls: Call[] = []

/** A save that only resolves (or fails) when the test says so. */
function controlledSave() {
  const calls: Call[] = []
  const save = vi.fn(
    (text: string) =>
      new Promise<void>((resolve, reject) => {
        calls.push({ text, resolve, reject })
        allCalls.push(calls[calls.length - 1])
      }),
  )
  return { save, calls }
}

function setUp(value: string, save: (text: string) => Promise<unknown>) {
  return renderHook(({ value }) => useAutosave({ value, save }), { initialProps: { value } })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(toast.error).mockClear()
})

afterEach(async () => {
  cleanup()
  await vi.advanceTimersByTimeAsync(0)
  allCalls.splice(0).forEach((call) => call.resolve())
  await vi.advanceTimersByTimeAsync(0)
  vi.useRealTimers()
})

describe('useAutosave', () => {
  it('saves a second after typing stops, once', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result } = setUp('', save)

    act(() => result.current.onChange('H'))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1))
    act(() => result.current.onChange('Hi'))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1))
    expect(save).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(save).toHaveBeenCalledExactlyOnceWith('Hi')
    expect(result.current.text).toBe('Hi')
  })

  it('does nothing when the text is unchanged', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result } = setUp('Same', save)

    act(() => result.current.onChange('Same'))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    await act(() => result.current.flush())

    expect(save).not.toHaveBeenCalled()
  })

  it('runs saves one at a time, then saves what was typed meanwhile', async () => {
    const { save, calls } = controlledSave()
    const { result } = setUp('', save)

    act(() => result.current.onChange('one'))
    void result.current.flush()
    act(() => result.current.onChange('one two'))
    void result.current.flush()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(calls.map((c) => c.text)).toEqual(['one'])

    await act(async () => calls[0].resolve())
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(calls.map((c) => c.text)).toEqual(['one', 'one two'])
  })

  it("doesn't let a refetch overwrite text typed since", async () => {
    const { save, calls } = controlledSave()
    const { result, rerender } = setUp('', save)

    act(() => result.current.onChange('Draft'))
    void result.current.flush()
    await act(() => vi.advanceTimersByTimeAsync(0))
    act(() => result.current.onChange('Draft, more'))
    // The save's refetch lands, carrying the older text.
    rerender({ value: 'Draft' })
    await act(async () => calls[0].resolve())

    expect(result.current.text).toBe('Draft, more')
  })

  it('takes a new value from the server when there are no unsaved edits', () => {
    const { result, rerender } = setUp('Old', vi.fn())

    rerender({ value: 'Changed elsewhere' })

    expect(result.current.text).toBe('Changed elsewhere')
  })

  it('saves unsaved edits on unmount', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result, unmount } = setUp('', save)

    act(() => result.current.onChange('Leaving'))
    unmount()
    await vi.advanceTimersByTimeAsync(0)

    expect(save).toHaveBeenCalledExactlyOnceWith('Leaving')
  })

  it('flushAllSaves saves every editor and waits for them', async () => {
    const { save, calls } = controlledSave()
    const a = setUp('', save)
    const b = setUp('', save)
    act(() => a.result.current.onChange('A'))
    act(() => b.result.current.onChange('B'))

    let done = false
    void flushAllSaves().then(() => (done = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(calls.map((c) => c.text).sort()).toEqual(['A', 'B'])
    expect(done).toBe(false)

    await act(async () => calls.forEach((c) => c.resolve()))
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(true)
    a.unmount()
    b.unmount()
  })

  it('keeps the edits and retries after a network failure', async () => {
    const save = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(undefined)
    const { result } = setUp('', save)

    act(() => result.current.onChange('Important'))
    await act(() => result.current.flush())
    expect(toast.error).toHaveBeenCalledWith('Couldn’t save your notes. Retrying…', expect.anything())

    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_RETRY_MS))
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('Important')
    expect(toast.dismiss).toHaveBeenCalled()
  })

  it("doesn't retry a save the server refused", async () => {
    const save = vi.fn().mockRejectedValue(new ApiError('Submodule not found', 404, null))
    const { result } = setUp('', save)

    act(() => result.current.onChange('Orphan'))
    await act(() => result.current.flush())
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_RETRY_MS * 2))
    await act(() => result.current.flush())

    expect(save).toHaveBeenCalledOnce()
    expect(toast.error).toHaveBeenCalledWith('Couldn’t save your notes: Submodule not found', expect.anything())
  })
})
