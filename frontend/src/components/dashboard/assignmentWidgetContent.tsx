import {
  BriefWidget,
  ChecklistWidget,
  CoveredTopicsOnly,
  FilesWidget,
  FlashcardsAction,
  FlashcardsWidget,
  GradeTargetWidget,
  LecturesWidget,
  NotesAction,
  NotesWidget,
  RevisionPlanWidget,
  TimeBudgetWidget,
  WordCountWidget,
} from '@/components/dashboard/AssignmentWidgets'
import { AssignmentCardOfTheDayWidget } from '@/components/dashboard/CardOfTheDayWidget'
import { ClockSettings, ClockWidget } from '@/components/dashboard/ClockWidget'
import type { WidgetContent } from '@/components/dashboard/DashboardWidget'
import { NowPlayingWidget } from '@/components/dashboard/NowPlayingWidget'
import { AssignmentWeakestTopicsWidget } from '@/components/dashboard/WeakestTopicsWidget'
import type { AssignmentWidgetId } from '@/lib/assignmentLayout'

/**
 * Each assignment-page widget's body, header action, scrolling and settings form; shared by the
 * page and its preview.
 */
export const ASSIGNMENT_WIDGET_CONTENT: Record<AssignmentWidgetId, WidgetContent> = {
  notes: { body: <NotesWidget />, action: <NotesAction /> },
  // These keep their add field or actions in place and scroll their own lists.
  checklist: { body: <ChecklistWidget />, scroll: false },
  revisionPlan: { body: <RevisionPlanWidget />, scroll: false },
  files: { body: <FilesWidget />, scroll: false },
  flashcards: { body: <FlashcardsWidget />, action: <FlashcardsAction /> },
  weakestTopics: {
    body: (
      <CoveredTopicsOnly>
        <AssignmentWeakestTopicsWidget />
      </CoveredTopicsOnly>
    ),
  },
  cardOfTheDay: {
    body: (
      <CoveredTopicsOnly>
        <AssignmentCardOfTheDayWidget />
      </CoveredTopicsOnly>
    ),
  },
  lectures: {
    body: (
      <CoveredTopicsOnly>
        <LecturesWidget />
      </CoveredTopicsOnly>
    ),
  },
  gradeTarget: { body: <GradeTargetWidget /> },
  brief: { body: <BriefWidget />, scroll: false },
  timeBudget: { body: <TimeBudgetWidget /> },
  wordCount: { body: <WordCountWidget /> },
  // Sizes itself to the widget.
  clock: { body: <ClockWidget />, scroll: false, settings: <ClockSettings /> },
  // Lays itself out to the widget's shape, like the clock.
  nowPlaying: { body: <NowPlayingWidget />, scroll: false },
}
