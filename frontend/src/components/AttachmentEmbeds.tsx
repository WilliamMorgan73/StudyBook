import { ExternalLink, ScanText, Upload } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'

import { DeleteIconButton } from '@/components/DeleteIconButton'
import { ExtractedTextDialog } from '@/components/ExtractedTextDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { deleteAttachment, type Attachment } from '@/lib/api'
import { KIND } from '@/lib/attachmentKinds'
import { isViewable } from '@/lib/materialPane'
import { listItem } from '@/lib/motion'
import { formatFileSize } from '@/lib/utils'
import { deleteWithUndo } from '@/lib/undoToast'

/** "PDF, 1.2 MB": what the file is and how big, for under its name. */
function fileDetails(attachment: Attachment): string {
  const { label } = KIND[attachment.kind]
  return attachment.size_bytes === null ? label : `${label}, ${formatFileSize(attachment.size_bytes)}`
}

/**
 * The file itself: the browser's PDF viewer, an image, or a media player. At preview size by
 * default; `fill` stretches it to its container instead (the topic page's material pane).
 */
export function PreviewBody({ attachment, fill = false }: { attachment: Attachment; fill?: boolean }) {
  const height = fill ? 'h-full' : 'h-[70vh]'
  const maxHeight = fill ? 'max-h-full' : 'max-h-[70vh]'
  switch (attachment.kind) {
    case 'pdf':
      return (
        <iframe
          // navpanes=0 hides the thumbnail sidebar Chrome otherwise opens.
          src={`${attachment.url}#view=FitH&navpanes=0`}
          title={attachment.filename}
          className={`block ${height} w-full rounded-lg border-0 bg-muted`}
        />
      )
    case 'image':
      return (
        <img src={attachment.url} alt={attachment.filename} className={`mx-auto block ${maxHeight} object-contain`} />
      )
    case 'video':
      return (
        <video src={attachment.url} controls autoPlay={!fill} className={`block ${maxHeight} w-full rounded-lg bg-black`} />
      )
    case 'audio':
      return <audio src={attachment.url} controls autoPlay={!fill} className="block w-full" />
    default:
      return null
  }
}

function PreviewDialog({
  attachment,
  open,
  onOpenChange,
}: {
  attachment: Attachment | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        {attachment && (
          <>
            <DialogHeader className="flex-row items-start justify-between gap-3 pr-8">
              <div className="min-w-0">
                <DialogTitle className="truncate" title={attachment.filename}>
                  {attachment.filename}
                </DialogTitle>
                <DialogDescription>{fileDetails(attachment)}</DialogDescription>
              </div>
              <Button size="sm" variant="ghost" asChild>
                <a href={attachment.url} target="_blank" rel="noreferrer">
                  <ExternalLink /> Open in new tab
                </a>
              </Button>
            </DialogHeader>
            <PreviewBody attachment={attachment} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * An Assignment's files, as the body of the assignment page's Files widget: one row each (type icon, name, type
 * and size, actions). Clicking a row previews a PDF, image, video or audio file in a dialog; files
 * the browser can't show (PPTX, other) open in a new tab instead.
 */
export function AttachmentEmbeds({
  attachments,
  upload,
  onChanged,
}: {
  attachments: Attachment[]
  upload: (file: File) => Promise<Attachment>
  onChanged: () => void
}) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [textOf, setTextOf] = useState<Attachment | null>(null)
  const [textOpen, setTextOpen] = useState(false)
  const [previewing, setPreviewing] = useState<Attachment | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function handleUpload(file: File) {
    setUploading(true)
    setError(null)
    try {
      await upload(file)
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the file.')
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function handleDelete(a: Attachment) {
    await deleteWithUndo({ label: a.filename, del: () => deleteAttachment(a.id), onUndone: onChanged })
    onChanged()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <input
        ref={fileInput}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void handleUpload(file)
        }}
      />
      {attachments.length > 0 && (
        <div className="-mt-1 flex shrink-0 items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground tabular-nums">
            {attachments.length} {attachments.length === 1 ? 'file' : 'files'}
          </span>
          <Button variant="ghost" size="sm" onClick={() => fileInput.current?.click()} disabled={uploading} className="-mr-2">
            <Upload /> {uploading ? 'Uploading…' : 'Upload'}
          </Button>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {attachments.length === 0 ? (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading}
          className="w-full rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {uploading ? 'Uploading…' : 'Upload the brief, a rubric or slides to keep them beside your notes.'}
        </button>
      ) : (
        <ul className="-mx-(--card-spacing) min-h-0 flex-1 divide-y overflow-x-hidden overflow-y-auto overscroll-contain border-t">
          <AnimatePresence initial={false}>
            {attachments.map((a) => {
              const { icon: Icon } = KIND[a.kind]
              const name = (
                <>
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{a.filename}</span>
                    <span className="block text-xs text-muted-foreground">{fileDetails(a)}</span>
                  </span>
                </>
              )
              const nameClass =
                'flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 pl-1 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
              return (
                <motion.li
                  key={a.id}
                  variants={listItem}
                  initial="hidden"
                  animate="shown"
                  exit="exit"
                  className="flex items-center gap-1 py-1.5 pr-2.5 pl-3 transition-colors hover:bg-muted/50"
                >
                  {isViewable(a.kind) ? (
                    <button
                      type="button"
                      title={`Preview ${a.filename}`}
                      onClick={() => {
                        setPreviewing(a)
                        setPreviewOpen(true)
                      }}
                      className={nameClass}
                    >
                      {name}
                    </button>
                  ) : (
                    <a href={a.url} target="_blank" rel="noreferrer" title={`Open ${a.filename}`} className={nameClass}>
                      {name}
                    </a>
                  )}
                  {a.text_extractable && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="View extracted text"
                      title="View extracted text"
                      onClick={() => {
                        setTextOf(a)
                        setTextOpen(true)
                      }}
                    >
                      <ScanText />
                    </Button>
                  )}
                  <DeleteIconButton label="Delete file" onClick={() => void handleDelete(a)} />
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
      <PreviewDialog attachment={previewing} open={previewOpen} onOpenChange={setPreviewOpen} />
      <ExtractedTextDialog attachment={textOf} open={textOpen} onOpenChange={setTextOpen} />
    </div>
  )
}
