// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AssignmentContext, type AssignmentData } from '@/components/dashboard/assignmentContext'
import { FlashcardsAction, FlashcardsWidget } from '@/components/dashboard/AssignmentWidgets'
import { listDueFlashcards, type Assignment } from '@/lib/api'
import { buildSampleData } from '@/lib/sampleData'
import { renderWithQuery } from '@/test/renderWithQuery'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  listDueFlashcards: vi.fn(async () => []),
}))

afterEach(cleanup)

const sample = buildSampleData(new Date(2026, 10, 2, 9), '#3366ff')
const exam = sample.module.assignments.find((a) => a.kind === 'exam')!

function renderWidget(covered: Assignment['covered_submodules'], openSettings = () => {}) {
  const data: AssignmentData = {
    assignment: { ...exam, covered_submodules: covered },
    module: sample.module,
    appSettings: null,
    refetch: async () => {},
    refetchModule: async () => {},
    openSettings,
    notes: {
      value: '',
      onChange: () => {},
      save: async () => {},
      upload: () => new Promise(() => {}),
      navigateWikilink: async () => {},
      sourceMode: false,
      setSourceMode: () => {},
    },
    editorRef: { current: null },
  }
  renderWithQuery(
    <MemoryRouter>
      <AssignmentContext value={data}>
        <FlashcardsAction />
        <FlashcardsWidget />
      </AssignmentContext>
    </MemoryRouter>,
  )
}

describe('assignment FlashcardsWidget', () => {
  it('has a row per covered topic, including one with no cards, and none for other topics', () => {
    const [first, second] = sample.module.submodules
    renderWidget([first, { id: 99_999, title: 'Amortised analysis' }])

    expect(screen.getByTitle(new RegExp(`^Study ${first.title}`))).toBeTruthy()
    expect(screen.getByText('Amortised analysis')).toBeTruthy()
    expect(screen.getByText('No cards')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add Amortised analysis cards' })).toBeTruthy()
    expect(screen.queryByText(second.title)).toBeNull()
    expect(screen.queryByText('No topic')).toBeNull()
  })

  it('studies the due cards across every covered topic and only those', async () => {
    const covered = sample.module.submodules.slice(0, 2)
    renderWidget(covered)

    fireEvent.click(screen.getByRole('button', { name: /^Study$/ }))

    await waitFor(() =>
      expect(listDueFlashcards).toHaveBeenCalledWith({ submoduleIds: covered.map((s) => s.id) }),
    )
  })

  it('asks for the covered topics when there are none, opening Settings', () => {
    const openSettings = vi.fn()
    renderWidget([], openSettings)

    expect(screen.queryByRole('button', { name: /^Study$/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Pick the topics this covers/ }))
    expect(openSettings).toHaveBeenCalled()
  })
})
