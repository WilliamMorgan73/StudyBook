import { describe, expect, it } from 'vitest'

import {
  assignmentBoard,
  COURSEWORK_DEFAULT_LAYOUT,
  EXAM_DEFAULT_LAYOUT,
} from '@/lib/assignmentLayout'
import { addableWidgets, DASHBOARD_ROWS, layoutBottom, normalizeLayout } from '@/lib/dashboardLayout'

describe('assignment boards', () => {
  it('start from the default for their kind', () => {
    expect(normalizeLayout(assignmentBoard('exam'), null)).toBe(EXAM_DEFAULT_LAYOUT)
    expect(normalizeLayout(assignmentBoard('coursework'), null)).toBe(COURSEWORK_DEFAULT_LAYOUT)
  })

  it('have defaults that fit one screen', () => {
    for (const layout of [EXAM_DEFAULT_LAYOUT, COURSEWORK_DEFAULT_LAYOUT]) {
      expect(layoutBottom(layout)).toBeLessThanOrEqual(DASHBOARD_ROWS)
      expect(normalizeLayout(assignmentBoard('exam'), layout)).toEqual(layout)
    }
  })

  it('drop the revision plan from a layout saved while the assignment was an exam', () => {
    const layout = normalizeLayout(assignmentBoard('coursework'), EXAM_DEFAULT_LAYOUT)
    expect(layout.map((item) => item.type)).toEqual(['notes', 'checklist', 'flashcards', 'files'])
  })

  it('only offer the revision plan on exams', () => {
    expect(addableWidgets(assignmentBoard('exam'), [])).toContain('revisionPlan')
    expect(addableWidgets(assignmentBoard('coursework'), [])).not.toContain('revisionPlan')
  })

  it('offer the clock and now playing on both kinds', () => {
    for (const kind of ['exam', 'coursework'] as const) {
      expect(addableWidgets(assignmentBoard(kind), [])).toEqual(expect.arrayContaining(['clock', 'nowPlaying']))
    }
  })

  it('only offer the word count on coursework', () => {
    expect(addableWidgets(assignmentBoard('coursework'), [])).toContain('wordCount')
    expect(addableWidgets(assignmentBoard('exam'), [])).not.toContain('wordCount')
  })
})
