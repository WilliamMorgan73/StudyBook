// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setAvailableUpdate } from '@/lib/updates'

import { AboutSettings } from './AboutSettings'
import { UpdateBanner } from './UpdateBanner'

const invoke = vi.fn()
const flushAllSaves = vi.fn(async () => {})
const order: string[] = []
vi.mock('@tauri-apps/api/core', () => ({ invoke: (cmd: string) => invoke(cmd) }))
vi.mock('@/lib/desktop', () => ({ isDesktop: true }))
vi.mock('@/lib/useAutosave', () => ({ flushAllSaves: () => flushAllSaves() }))
vi.mock('@/lib/queries', () => ({ saveAppSettings: vi.fn(async () => {}) }))

const UPDATE = { version: '0.9.1', currentVersion: '0.9.0', notesUrl: 'https://github.com/x/releases/tag/v0.9.1' }

beforeEach(() => {
  vi.stubEnv('DEV', false)
  invoke.mockReset()
  order.length = 0
  flushAllSaves.mockImplementation(async () => {
    order.push('flush')
  })
})

afterEach(() => {
  cleanup()
  act(() => setAvailableUpdate(null))
  vi.unstubAllEnvs()
})

describe('UpdateBanner', () => {
  it('checks at launch and offers a newer release', async () => {
    invoke.mockResolvedValue(UPDATE)

    render(<UpdateBanner checkAutomatically />)

    expect(await screen.findByText(/StudyBook 0.9.1 is available/)).toBeTruthy()
    expect(invoke).toHaveBeenCalledWith('update_check')
  })

  it("doesn't check when automatic checks are off, or show anything when up to date", async () => {
    render(<UpdateBanner checkAutomatically={false} />)
    expect(invoke).not.toHaveBeenCalled()
    cleanup()

    invoke.mockResolvedValue(null)
    render(<UpdateBanner checkAutomatically />)
    await act(async () => {})
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('saves unsaved notes before installing', async () => {
    invoke.mockImplementation(async (cmd: string) => {
      order.push(cmd)
      return cmd === 'update_check' ? UPDATE : undefined
    })
    render(<UpdateBanner checkAutomatically />)

    fireEvent.click(await screen.findByRole('button', { name: 'Restart to update' }))

    expect(await screen.findByText(/Installing StudyBook 0.9.1/)).toBeTruthy()
    expect(order).toEqual(['update_check', 'flush', 'update_install'])
  })

  it('shows a failed download and offers it again', async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'update_install') throw "Couldn't download the update: offline"
      return UPDATE
    })
    render(<UpdateBanner checkAutomatically />)

    fireEvent.click(await screen.findByRole('button', { name: 'Restart to update' }))

    expect(await screen.findByText("Couldn't download the update: offline")).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Restart to update' })).toBeTruthy()
  })

  it('can be dismissed', async () => {
    invoke.mockResolvedValue(UPDATE)
    render(<UpdateBanner checkAutomatically />)

    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }))

    expect(screen.queryByText(/is available/)).toBeNull()
  })
})

describe('AboutSettings in the desktop app', () => {
  const settings = { check_for_updates: true } as Parameters<typeof AboutSettings>[0]['settings']

  it('checks by hand and says when it is up to date', async () => {
    invoke.mockResolvedValue(null)
    render(<AboutSettings settings={settings} />)

    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }))

    expect((await screen.findByRole('status')).textContent).toBe('You’re up to date.')
  })

  it('finding an update by hand shows the banner too', async () => {
    invoke.mockResolvedValue(UPDATE)
    render(
      <>
        <AboutSettings settings={settings} />
        <UpdateBanner checkAutomatically={false} />
      </>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }))

    // Settings says so, and the banner (no automatic check of its own) offers it.
    expect(await screen.findByRole('button', { name: 'Restart to update' })).toBeTruthy()
    expect(screen.getByText('StudyBook 0.9.1 is available.', { selector: 'span' })).toBeTruthy()
  })
})
