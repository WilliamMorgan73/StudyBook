import { Textarea } from '@/components/ui/textarea'
import { getQuickNote, updateQuickNote } from '@/lib/api'
import { queryKeys, useApiQuery, withSample } from '@/lib/queries'
import { useSampleData } from '@/lib/sampleData'
import { useAutosave } from '@/lib/useAutosave'

/**
 * A borderless textarea that fills its widget and autosaves (`useAutosave`). Give it a `key` per
 * record (module, assignment), so an edit can never be saved to the next one shown in its place.
 */
export function NotepadArea({
  value,
  onSave,
  placeholder = 'Jot something down…',
}: {
  value: string
  onSave: (content: string) => Promise<unknown>
  placeholder?: string
}) {
  const draft = useAutosave({ value, save: onSave })

  return (
    <Textarea
      value={draft.text}
      onChange={(e) => draft.onChange(e.target.value)}
      onBlur={() => void draft.flush()}
      placeholder={placeholder}
      // Fills its dashboard widget however big that is, and scrolls inside it.
      className="min-h-0 w-full flex-1 resize-none overflow-y-auto border-0 bg-transparent p-0 text-sm shadow-none [field-sizing:fixed] focus-visible:ring-0"
    />
  )
}

/** The Overview's notepad. */
export function QuickNotepad() {
  const sample = useSampleData()
  const note = useApiQuery(withSample(sample, queryKeys.quickNote), () =>
    sample ? Promise.resolve(sample.quickNote) : getQuickNote(),
  )
  return <NotepadArea value={note.data?.content ?? ''} onSave={updateQuickNote} />
}
