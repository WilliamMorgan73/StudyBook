// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { recentErrors } from '@/lib/errorLog'

import { ErrorBoundary } from './ErrorBoundary'

function BrokenComponent(): ReactNode {
  throw new Error('Test crash')
}

function WorkingComponent() {
  return <div>Everything is fine</div>
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <WorkingComponent />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Everything is fine')).not.toBeNull()
  })

  it('renders fallback error screen when a child throws', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Something went wrong')).not.toBeNull()
    expect(screen.getByText('Application Error')).not.toBeNull()
    expect(screen.getByRole('button', { name: /Reload page/i })).not.toBeNull()
    expect(screen.getByRole('button', { name: /Go to Overview/i })).not.toBeNull()

    consoleError.mockRestore()
  })

  it('logs the crash and copies the details for a bug report', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const writeText = vi.fn(async (_text: string) => {})
    Object.assign(navigator, { clipboard: { writeText } })

    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Copy details/ }))

    expect(recentErrors().at(-1)?.message).toBe('Crashed: Error: Test crash')
    expect(await screen.findByRole('button', { name: /Copied/ })).not.toBeNull()
    const copied = writeText.mock.calls[0][0]
    expect(copied).toMatch(/^StudyBook .+\nOS: /)
    expect(copied).toContain('Error: Test crash')
    expect(screen.getByRole('button', { name: /Report this problem/ })).not.toBeNull()
  })
})
