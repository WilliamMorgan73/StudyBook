// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, getAssignment, updateAssignment, type Assignment, type ModuleRead } from '@/lib/api'
import type { LayoutItem } from '@/lib/dashboardLayout'
import { renderWithQuery } from '@/test/renderWithQuery'

import { AssignmentPage } from './AssignmentPage'

const assignment: Assignment = {
  id: 7,
  module_id: 3,
  title: 'Sorting coursework',
  description: null,
  due_at: null,
  status: 'not_started',
  weight_percent: 20,
  grade_earned: null,
  grade_max: null,
  notes_markdown: 'Merge sort runs in $O(n \\log n)$.\n\n$$\nT(n) = 2T(n/2) + n\n$$',
  kind: 'coursework',
  duration_minutes: null,
  location: null,
  attachments: [],
  todos: [],
  covered_submodules: [],
  dashboard_layout: null,
  dashboard_scroll: null,
  word_limit: null,
}

const module: ModuleRead = { id: 3, name: 'Algorithms', code: null, color: '#3366ff', term: null, credits: null, completed_at: null, year_id: 1, flashcards_paused: false }

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAssignment: vi.fn(async () => assignment),
  getModule: vi.fn(async () => module),
  getAppSettings: vi.fn(() => new Promise(() => {})),
  updateAssignment: vi.fn(async () => assignment),
}))

// The real grid waits to measure its box, which jsdom never gives it: lay the widgets out in order.
vi.mock('@/components/dashboard/DashboardGrid', () => ({
  DashboardGrid: ({
    layout,
    renderWidget,
  }: {
    layout: LayoutItem[]
    renderWidget: (item: LayoutItem, slot: number) => React.ReactNode
  }) => layout.map((item, slot) => <div key={item.i}>{renderWidget(item, slot)}</div>),
}))

afterEach(cleanup)

function renderPage() {
  renderWithQuery(
    <MemoryRouter initialEntries={['/modules/3/assignments/7']}>
      <Routes>
        <Route path="/modules/:moduleId/assignments/:assignmentId" element={<AssignmentPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AssignmentPage notes', () => {
  it('renders inline and display maths with KaTeX', async () => {
    renderPage()

    // The notes are the live editor: maths off the cursor line renders as KaTeX widgets.
    const notes = (await screen.findByText(/Merge sort runs in/)).closest('.cm-editor')!
    expect(notes.querySelector('.katex')).not.toBeNull()
    expect(notes.querySelector('.katex-display')).not.toBeNull()
  })
})

describe('AssignmentPage load failures', () => {
  it('says the assignment is gone when the backend answers 404', async () => {
    vi.mocked(getAssignment).mockRejectedValueOnce(new ApiError('Assignment not found', 404, null))
    renderPage()

    expect(await screen.findByText('Assignment not found')).toBeTruthy()
    expect(screen.queryByText('Server offline')).toBeNull()
  })

  it('shows the offline state when the backend is unreachable, and Retry loads the page', async () => {
    vi.mocked(getAssignment).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderPage()

    expect(await screen.findByText('Server offline')).toBeTruthy()
    expect(screen.queryByText('Assignment not found')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Retry connection/ }))
    expect(await screen.findByText(/Merge sort runs in/)).toBeTruthy()
  })
})

describe('AssignmentPage layout', () => {
  it('shows the coursework widgets, and saves the layout once a widget is removed', async () => {
    renderPage()

    expect(await screen.findByText('Notes')).toBeTruthy()
    expect(screen.getByText('Checklist')).toBeTruthy()
    expect(screen.getByText('Files')).toBeTruthy()
    // Coursework has no revision plan.
    expect(screen.queryByText('Revision plan')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Edit layout/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Files' }))
    expect(screen.queryByText('Files')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Done/ }))

    await waitFor(() => expect(updateAssignment).toHaveBeenCalled())
    const saved = vi.mocked(updateAssignment).mock.calls[0][1]
    expect(saved.dashboard_layout?.map((item) => item.type)).toEqual(['notes', 'checklist'])
    expect(saved.dashboard_scroll).toBeNull()
  })
})

describe('AssignmentPage header', () => {
  it('leaves the description out while the Brief widget shows it', async () => {
    vi.mocked(getAssignment).mockResolvedValueOnce({ ...assignment, description: 'Implement merge sort.' })
    renderPage()
    expect(await screen.findByTitle('Implement merge sort.')).toBeTruthy()
    cleanup()

    vi.mocked(getAssignment).mockResolvedValueOnce({
      ...assignment,
      description: 'Implement merge sort.',
      dashboard_layout: [
        { i: 'notes', type: 'notes', x: 0, y: 0, w: 8, h: 14 },
        { i: 'brief', type: 'brief', x: 8, y: 0, w: 4, h: 5 },
      ],
    })
    renderPage()
    expect(await screen.findByText('Brief')).toBeTruthy()
    expect(screen.queryByTitle('Implement merge sort.')).toBeNull()
  })
})
