import {
  ChecklistWidget,
  FilesWidget,
  NotesAction,
  NotesWidget,
  RevisionPlanWidget,
} from '@/components/dashboard/AssignmentWidgets'
import type { WidgetContent } from '@/components/dashboard/DashboardWidget'
import type { AssignmentWidgetId } from '@/lib/assignmentLayout'

/** Each assignment-page widget's body, header action and scrolling. */
export const ASSIGNMENT_WIDGET_CONTENT: Record<AssignmentWidgetId, WidgetContent> = {
  notes: { body: <NotesWidget />, action: <NotesAction /> },
  // These keep their add field or actions in place and scroll their own lists.
  checklist: { body: <ChecklistWidget />, scroll: false },
  revisionPlan: { body: <RevisionPlanWidget />, scroll: false },
  files: { body: <FilesWidget />, scroll: false },
}
