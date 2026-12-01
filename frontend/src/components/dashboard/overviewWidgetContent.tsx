import { ActivityWidget } from '@/components/dashboard/ActivityWidget'
import { AgendaWidget, CalendarWidget } from '@/components/dashboard/CalendarWidget'
import { CardOfTheDaySettings, CardOfTheDayWidget } from '@/components/dashboard/CardOfTheDayWidget'
import { ClockSettings, ClockWidget } from '@/components/dashboard/ClockWidget'
import type { WidgetContent } from '@/components/dashboard/DashboardWidget'
import { GradeTargetSettings, GradeTargetWidget } from '@/components/dashboard/GradeTargetWidget'
import { CalendarSettings } from '@/components/dashboard/DayListSettings'
import {
  FlashcardsDueWidget,
  ModulesSettings,
  ModulesWidget,
  RevisionTodayWidget,
  TodoWidget,
  UpcomingWidget,
} from '@/components/dashboard/ListWidgets'
import { NowPlayingWidget } from '@/components/dashboard/NowPlayingWidget'
import { NowWidget } from '@/components/dashboard/NowWidget'
import { PredictedClassSettings, PredictedClassWidget } from '@/components/dashboard/PredictedClassWidget'
import { PinnedSettings, PinnedWidget } from '@/components/dashboard/PinnedWidget'
import { ProgressWidget } from '@/components/dashboard/ProgressWidget'
import { TimelineSettings, TimelineWidget } from '@/components/dashboard/TimelineWidget'
import { DegreeProgressWidget, YearsWidget } from '@/components/dashboard/YearWidgets'
import { WeakestTopicsWidget } from '@/components/dashboard/WeakestTopicsWidget'
import { QuickNotepad } from '@/components/QuickNotepad'
import type { WidgetId } from '@/lib/dashboardLayout'

/**
 * Each Overview widget's body, scrolling and settings form (for widgets with `WidgetInfo.config`);
 * shared by the Overview and its preview.
 */
export const OVERVIEW_WIDGET_CONTENT: Record<WidgetId, WidgetContent> = {
  calendar: { body: <CalendarWidget />, settings: <CalendarSettings /> },
  agenda: { body: <AgendaWidget /> },
  upcoming: { body: <UpcomingWidget /> },
  todo: { body: <TodoWidget /> },
  // The ring sizes itself to the widget, dropping its legend and caption when they don't fit.
  progress: { body: <ProgressWidget />, scroll: false },
  notepad: { body: <QuickNotepad /> },
  modules: { body: <ModulesWidget />, settings: <ModulesSettings /> },
  revisionToday: { body: <RevisionTodayWidget /> },
  flashcardsDue: { body: <FlashcardsDueWidget /> },
  // Sizes itself to the widget, like the ring.
  clock: { body: <ClockWidget />, scroll: false, settings: <ClockSettings /> },
  timeline: { body: <TimelineWidget />, settings: <TimelineSettings /> },
  gradeTarget: { body: <GradeTargetWidget />, settings: <GradeTargetSettings /> },
  // The tiles share the widget's space, scrolling only when there are too many.
  pinned: { body: <PinnedWidget />, settings: <PinnedSettings />, scroll: false },
  now: { body: <NowWidget /> },
  cardOfTheDay: { body: <CardOfTheDayWidget />, settings: <CardOfTheDaySettings /> },
  weakestTopics: { body: <WeakestTopicsWidget /> },
  activity: { body: <ActivityWidget /> },
  // Lays itself out to the widget's shape, like the clock.
  nowPlaying: { body: <NowPlayingWidget />, scroll: false },
  // The ring sizes itself to the widget, like Progress.
  degreeProgress: { body: <DegreeProgressWidget />, scroll: false },
  years: { body: <YearsWidget /> },
  predictedClass: { body: <PredictedClassWidget />, settings: <PredictedClassSettings /> },
}
