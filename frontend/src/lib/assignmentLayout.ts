// The assignment page's board (#63): its widget registry and a default layout per kind, saved per
// assignment as `assignments.dashboard_layout` (null = the kind's default). See `lib/dashboardLayout.ts`.

import { CLOCK_WIDGET, NOW_PLAYING_WIDGET, type Board, type LayoutItem, type WidgetInfo } from '@/lib/dashboardLayout'
import type { AssignmentKind } from '@/lib/api'

export type AssignmentWidgetId =
  | 'notes'
  | 'checklist'
  | 'revisionPlan'
  | 'flashcards'
  | 'weakestTopics'
  | 'cardOfTheDay'
  | 'lectures'
  | 'gradeTarget'
  | 'brief'
  | 'timeBudget'
  | 'wordCount'
  | 'files'
  | 'clock'
  | 'nowPlaying'

export const ASSIGNMENT_WIDGETS: Record<AssignmentWidgetId, WidgetInfo> = {
  notes: { title: 'Notes', description: 'Plan, outline and draft', minW: 4, minH: 4, defaultW: 8, defaultH: 14 },
  checklist: {
    title: 'Checklist',
    description: 'The work broken into steps',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 6,
  },
  revisionPlan: {
    title: 'Revision plan',
    description: 'Revision sessions spread over the days before the exam',
    minW: 3,
    minH: 4,
    defaultW: 4,
    defaultH: 5,
  },
  flashcards: {
    title: 'Flashcards',
    description: 'Cards for each topic this covers, and how many are due',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 5,
  },
  weakestTopics: {
    title: 'Weakest topics',
    description: 'The topics this covers, by how often you forget their cards',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 5,
  },
  cardOfTheDay: {
    title: 'Card of the day',
    description: 'Review the due cards for the topics this covers, one at a time',
    minW: 3,
    minH: 4,
    defaultW: 4,
    defaultH: 6,
  },
  lectures: {
    title: 'Lectures',
    description: 'Lectures on the topics this covers, newest first',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 5,
  },
  gradeTarget: {
    title: 'Grade target',
    description: 'What this needs for the module to hit your target',
    minW: 3,
    minH: 4,
    defaultW: 4,
    defaultH: 5,
  },
  brief: {
    title: 'Brief',
    description: 'The brief, or the question you’re answering, in full',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 5,
  },
  timeBudget: {
    title: 'Time budget',
    description: 'Time left against work left: steps a day, or revision sessions to go',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 3,
  },
  wordCount: {
    title: 'Word count',
    description: 'Words in your notes against the word limit',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 3,
  },
  files: {
    title: 'Files',
    description: 'The brief, a rubric or slides',
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
  },
  clock: CLOCK_WIDGET,
  nowPlaying: NOW_PLAYING_WIDGET,
}

/** Widgets only exams have: a coursework board neither offers nor shows them. */
const EXAM_ONLY: AssignmentWidgetId[] = ['revisionPlan']
/** And the other way round: exams have no word limit. */
const COURSEWORK_ONLY: AssignmentWidgetId[] = ['wordCount']

/**
 * The registry without `leftOut`. Leaving widgets out of a board's registry is what keeps them off
 * it: `normalizeLayout` drops them from a layout saved while the assignment was the other kind, and
 * "Add widget" doesn't offer them.
 */
function widgetsWithout(leftOut: AssignmentWidgetId[]): Record<AssignmentWidgetId, WidgetInfo> {
  return Object.fromEntries(
    Object.entries(ASSIGNMENT_WIDGETS).filter(([id]) => !leftOut.includes(id as AssignmentWidgetId)),
  ) as Record<AssignmentWidgetId, WidgetInfo>
}

/** The page as it was before it was customisable: notes, with the checklist and files beside them. */
export const COURSEWORK_DEFAULT_LAYOUT: LayoutItem<AssignmentWidgetId>[] = [
  { i: 'notes', type: 'notes', x: 0, y: 0, w: 8, h: 14 },
  { i: 'checklist', type: 'checklist', x: 8, y: 0, w: 4, h: 7 },
  { i: 'files', type: 'files', x: 8, y: 7, w: 4, h: 7 },
]

/** As coursework, with the revision plan and the covered topics' flashcards between the checklist and the files. */
export const EXAM_DEFAULT_LAYOUT: LayoutItem<AssignmentWidgetId>[] = [
  { i: 'notes', type: 'notes', x: 0, y: 0, w: 8, h: 14 },
  { i: 'checklist', type: 'checklist', x: 8, y: 0, w: 4, h: 3 },
  { i: 'revisionPlan', type: 'revisionPlan', x: 8, y: 3, w: 4, h: 4 },
  { i: 'flashcards', type: 'flashcards', x: 8, y: 7, w: 4, h: 4 },
  { i: 'files', type: 'files', x: 8, y: 11, w: 4, h: 3 },
]

export const EXAM_BOARD: Board<AssignmentWidgetId> = {
  widgets: widgetsWithout(COURSEWORK_ONLY),
  defaultLayout: EXAM_DEFAULT_LAYOUT,
  defaultScroll: false,
}

export const COURSEWORK_BOARD: Board<AssignmentWidgetId> = {
  widgets: widgetsWithout(EXAM_ONLY),
  defaultLayout: COURSEWORK_DEFAULT_LAYOUT,
  defaultScroll: false,
}

export function assignmentBoard(kind: AssignmentKind): Board<AssignmentWidgetId> {
  return kind === 'exam' ? EXAM_BOARD : COURSEWORK_BOARD
}
