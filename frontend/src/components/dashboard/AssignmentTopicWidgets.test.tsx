// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AssignmentContext } from '@/components/dashboard/assignmentContext'
import { ASSIGNMENT_WIDGET_CONTENT } from '@/components/dashboard/assignmentWidgetContent'
import { listDueFlashcards, listWeakestTopics, type Assignment } from '@/lib/api'
import type { AssignmentWidgetId } from '@/lib/assignmentLayout'
import { buildSampleData } from '@/lib/sampleData'
import { assignmentData } from '@/test/assignmentData'
import { renderWithQuery } from '@/test/renderWithQuery'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  listDueFlashcards: vi.fn(async () => []),
  listWeakestTopics: vi.fn(async () => []),
}))

// Now, as the widgets judge what's due by the clock.
const NOW = new Date()
const sample = buildSampleData(NOW, '#3366ff')
const exam = sample.module.assignments.find((a) => a.kind === 'exam')!
const graded = sample.module.assignments.find((a) => a.status === 'graded')!
const [sorting, graphs] = sample.module.submodules

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})
afterEach(cleanup)

function renderWidget(type: AssignmentWidgetId, assignment: Assignment, openSettings = () => {}) {
  renderWithQuery(
    <MemoryRouter>
      <AssignmentContext value={assignmentData(assignment, sample.module, openSettings)}>
        {ASSIGNMENT_WIDGET_CONTENT[type].body}
      </AssignmentContext>
    </MemoryRouter>,
  )
}

describe('covered-topic widgets', () => {
  it.each(['weakestTopics', 'cardOfTheDay', 'lectures'] as const)('%s asks for covered topics when there are none', (type) => {
    const openSettings = vi.fn()
    renderWidget(type, { ...exam, covered_submodules: [] }, openSettings)
    screen.getByRole('button', { name: /Pick the topics this covers/ }).click()
    expect(openSettings).toHaveBeenCalled()
  })

  it('Weakest topics ranks only the covered topics, and names those with no cards', async () => {
    vi.mocked(listWeakestTopics).mockResolvedValueOnce([
      { id: sorting.id, title: sorting.title, module_id: sample.module.id, module_name: '', weakness: 0.7, card_count: 4 },
    ])
    renderWidget('weakestTopics', { ...exam, covered_submodules: [sorting, graphs] })

    expect(await screen.findByText(sorting.title)).toBeTruthy()
    expect(screen.getByText(`No cards yet: ${graphs.title}`)).toBeTruthy()
    expect(listWeakestTopics).toHaveBeenCalledWith({ limit: 50, moduleId: undefined, submoduleIds: [sorting.id, graphs.id] })
  })

  it("Card of the day serves the covered topics' due cards, and says when the next is due", async () => {
    renderWidget('cardOfTheDay', { ...exam, covered_submodules: [sorting] })

    expect(await screen.findByText(/Nothing due across these topics\. Next card due/)).toBeTruthy()
    expect(listDueFlashcards).toHaveBeenCalledWith({ submoduleIds: [sorting.id] })
  })

  it('Lectures lists those on the covered topics, newest first', () => {
    renderWidget('lectures', { ...exam, covered_submodules: [sorting] })

    const expected = sample.module.lectures
      .filter((l) => l.submodules.some((s) => s.id === sorting.id))
      .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at))
      .map((l) => l.title)
    expect(expected.length).toBeGreaterThan(0)
    expect(screen.getAllByText((_, el) => el?.tagName === 'P' && expected.includes(el.textContent ?? '')).map((p) => p.textContent)).toEqual(expected)
  })
})

describe('Grade target', () => {
  it('gives the average still needed on an ungraded assignment', () => {
    renderWidget('gradeTarget', exam)
    // 13.6 of 70 earned (68% on 20%), so the other 80% needs 70.5% on average.
    expect(screen.getByText('You need 71% on this')).toBeTruthy()
  })

  it("uses the module page's stored target", () => {
    localStorage.setItem(`studybook.gradeTarget.${sample.module.id}`, '50')
    renderWidget('gradeTarget', exam)
    expect(screen.getByText('You need 46% on this')).toBeTruthy()
  })

  it("shows a graded assignment's score and what the module now needs", async () => {
    renderWidget('gradeTarget', graded)
    expect(screen.getByText('You got 68%')).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/The module: needs 71% across the other 80% of the grade/)).toBeTruthy())
  })
})
