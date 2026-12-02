import { ArrowLeftRight, ClipboardPaste, ExternalLink, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { PreviewBody } from '@/components/AttachmentEmbeds'
import { ExtractedTextBody } from '@/components/ExtractedTextDialog'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Attachment } from '@/lib/api'
import { KIND } from '@/lib/attachmentKinds'
import {
  defaultView,
  effectiveView,
  isViewable,
  pickAttachment,
  type MaterialPaneState,
} from '@/lib/materialPane'
import { cn } from '@/lib/utils'

/**
 * A topic's lecture material beside its notes (#149): one of the topic's files, shown as the file
 * itself (the browser's PDF viewer, an image, a player) or as its extracted text, where a selection
 * can be copied straight into the notes at the cursor.
 */
export function MaterialPane({
  attachments,
  state,
  onStateChange,
  onInsert,
  upload,
  onClose,
}: {
  attachments: readonly Attachment[]
  state: MaterialPaneState
  onStateChange: (patch: Partial<MaterialPaneState>) => void
  /** Puts text into the notes at the editor's cursor. */
  onInsert: (text: string) => void
  /** Uploads a file to the topic, resolving once the topic lists it. */
  upload: (file: File) => Promise<Attachment>
  onClose: () => void
}) {
  const attachment = pickAttachment(attachments, state.attachmentId)
  const view = attachment ? effectiveView(attachment, state.view) : 'file'
  const canToggle = attachment !== null && attachment.text_extractable && isViewable(attachment.kind)

  return (
    <section aria-label="Lecture material" className="flex h-full min-w-0 flex-col bg-background">
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        {attachment ? (
          <Select
            value={String(attachment.id)}
            onValueChange={(value) => {
              const next = attachments.find((a) => String(a.id) === value)
              if (next) onStateChange({ attachmentId: next.id, view: defaultView(next.kind) })
            }}
          >
            <SelectTrigger size="sm" aria-label="File" className="max-w-64 min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {attachments.map((a) => {
                const { icon: Icon } = KIND[a.kind]
                return (
                  <SelectItem key={a.id} value={String(a.id)}>
                    <Icon className="text-muted-foreground" aria-hidden />
                    <span className="truncate">{a.filename}</span>
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
        ) : (
          <span className="px-1 text-sm font-medium">Material</span>
        )}
        {canToggle && (
          <div role="group" aria-label="Show" className="ml-1 inline-flex rounded-lg bg-muted p-0.5">
            {(['file', 'text'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => onStateChange({ view: v })}
                className={cn(
                  'rounded-md px-2 py-0.5 text-xs text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  view === v && 'bg-background text-foreground shadow-sm',
                )}
              >
                {v === 'file' ? 'File' : 'Text'}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center">
          {attachment && (
            <Button size="icon-sm" variant="ghost" asChild>
              <a href={attachment.url} target="_blank" rel="noreferrer" aria-label="Open in new tab" title="Open in new tab">
                <ExternalLink />
              </a>
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Swap sides"
            title="Swap sides"
            onClick={() => onStateChange({ side: state.side === 'left' ? 'right' : 'left' })}
          >
            <ArrowLeftRight />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Close material" title="Close" onClick={onClose}>
            <X />
          </Button>
        </div>
      </div>

      {!attachment ? (
        <EmptyMaterial upload={upload} onUploaded={(a) => onStateChange({ attachmentId: a.id, view: defaultView(a.kind) })} />
      ) : view === 'text' ? (
        <TextMaterial key={attachment.id} attachment={attachment} onInsert={onInsert} />
      ) : isViewable(attachment.kind) ? (
        <div className="min-h-0 flex-1 overflow-auto p-2">
          <PreviewBody key={attachment.id} attachment={attachment} fill />
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
          <p>This file can't be shown here, and no text could be taken from it.</p>
          <Button size="sm" variant="outline" asChild>
            <a href={attachment.url} target="_blank" rel="noreferrer">
              <ExternalLink /> Open file
            </a>
          </Button>
        </div>
      )}
    </section>
  )
}

/** The file's extracted text, with "Copy into notes" for whatever is selected in it. */
function TextMaterial({ attachment, onInsert }: { attachment: Attachment; onInsert: (text: string) => void }) {
  const textRef = useRef<HTMLPreElement>(null)
  const [selected, setSelected] = useState('')

  useEffect(() => {
    function onSelectionChange() {
      const selection = document.getSelection()
      const text = textRef.current
      if (!selection || !text || selection.isCollapsed || !text.contains(selection.anchorNode)) {
        setSelected('')
        return
      }
      setSelected(selection.toString().trim())
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5 text-xs text-muted-foreground">
        <span>{selected ? 'Selected text goes in at the cursor.' : 'Select text to copy it into your notes.'}</span>
        <Button
          size="sm"
          variant="secondary"
          disabled={!selected}
          // Keep the selection: a click would otherwise clear it before onClick reads it.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (selected) onInsert(selected)
          }}
        >
          <ClipboardPaste /> Copy into notes
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <ExtractedTextBody attachmentId={attachment.id} fill textRef={textRef} />
      </div>
    </div>
  )
}

function EmptyMaterial({
  upload,
  onUploaded,
}: {
  upload: (file: File) => Promise<Attachment>
  onUploaded: (attachment: Attachment) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleUpload(file: File) {
    setUploading(true)
    setError(null)
    try {
      onUploaded(await upload(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the file.')
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
      <p>Upload the lecture slides or a PDF to read them beside your notes.</p>
      <input
        ref={fileInput}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void handleUpload(file)
        }}
      />
      <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()} disabled={uploading}>
        <Upload /> {uploading ? 'Uploading…' : 'Upload a file'}
      </Button>
      {error && <p className="text-destructive">{error}</p>}
    </div>
  )
}
