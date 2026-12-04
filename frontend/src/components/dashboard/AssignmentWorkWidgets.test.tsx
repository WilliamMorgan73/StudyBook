// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AssignmentContext } from '@/components/dashboard/assignmentContext'
import { ASSIGNMENT_WIDGET_CONTENT } from '@/components/dashboard/assignmentWidgetContent'
import { listRevisionSessions, updateAssignment, type Assignment } from '@/lib/api'
import type { AssignmentWidgetId } from '@/lib/assignmentLayout'
import { buildSampleData } from '@/lib/sampleData'
import { assignmentData } from '@/test/assignmentData'
import { renderWithQuery } from '@/test/renderWithQuery'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  updateAssignment: vi.fn(async () => ({})),
  listRevisionSessions: vi.fn(async () => []),
}))

const sample = buildSampleData(new Date(), '#3366ff')
const coursework = sample.module.assignments.find((a) => a.id === 9302)!
const exam = sample.module.assignments.find((a) => a.kind === 'exam')!

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

function renderWidget(type: AssignmentWidgetId, assignment: Assignment, notes = '', openSettings = () => {}) {
  const data = assignmentData(assignment, sample.module, openSettings)
  data.notes.value = notes
  renderWithQuery(
    <MemoryRouter>
      <AssignmentContext value={data}>{ASSIGNMENT_WIDGET_CONTENT[type].body}</AssignmentContext>
    </MemoryRouter>,
  )
}

describe('Brief', () => {
  it('saves the description as typed on blur, and clears it when emptied', async () => {
    renderWidget('brief', { ...coursework, description: 'Old brief' })
    const box = screen.getByPlaceholderText(/Paste the brief/)
    fireEvent.change(box, { target: { value: '  Compare BFS and Dijkstra.  ' } })
    fireEvent.blur(box)
    expect(updateAssignment).toHaveBeenCalledWith(coursework.id, { description: '  Compare BFS and Dijkstra.  ' })

    fireEvent.change(box, { target: { value: '   ' } })
    fireEvent.blur(box)
    // After the first save settles: saves run one at a time.
    await vi.waitFor(() => expect(updateAssignment).toHaveBeenLastCalledWith(coursework.id, { description: null }))
  })
})

describe('Word count', () => {
  it('counts the notes, and points to Settings without a limit', () => {
    const openSettings = vi.fn()
    renderWidget('wordCount', { ...coursework, word_limit: null }, 'Three whole words', openSettings)
    expect(screen.getByText('3 words')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Set a limit in Settings/ }))
    expect(openSettings).toHaveBeenCalled()
  })

  it('shows what is left under the limit, and how far over it is', () => {
    renderWidget('wordCount', { ...coursework, word_limit: 10 }, 'one two three four five six seven eight nine')
    expect(screen.getByText('1 left')).toBeTruthy()
    cleanup()
    renderWidget('wordCount', { ...coursework, word_limit: 3 }, 'one two three four five')
    expect(screen.getByText('2 over the limit')).toBeTruthy()
  })
})

describe('Time budget', () => {
  it("gives coursework's daily pace", () => {
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    // Late on the fourth calendar day from today.
    const due = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 4, 23, 0)
    const inFourDays = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}T23:00:00`
    const todos = [false, false, false, true].map((done, i) => ({ ...coursework.todos[0], id: i, done }))
    renderWidget('timeBudget', { ...coursework, due_at: inFourDays, todos })
    expect(screen.getByText('≈ 1 step a day')).toBeTruthy()
    expect(screen.getByText('3 steps left over 4 days.')).toBeTruthy()
  })

  it('offers to plan revision for an exam with no plan', async () => {
    renderWidget('timeBudget', exam)
    expect(await screen.findByRole('button', { name: /Plan revision/ })).toBeTruthy()
    expect(listRevisionSessions).toHaveBeenCalledWith({ assignmentId: exam.id })
  })
})
