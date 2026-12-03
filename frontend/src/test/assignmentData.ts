import type { AssignmentData } from '@/components/dashboard/assignmentContext'
import type { Assignment, ModuleDetail } from '@/lib/api'

/** An `AssignmentContext` value for widget tests: the given assignment and module, everything else inert. */
export function assignmentData(assignment: Assignment, module: ModuleDetail | null, openSettings = () => {}): AssignmentData {
  return {
    assignment,
    module,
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
}
