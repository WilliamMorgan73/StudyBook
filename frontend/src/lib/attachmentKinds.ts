import { File, FileText, Film, Image as ImageIcon, Music, Presentation, type LucideIcon } from 'lucide-react'

import type { AttachmentKind } from '@/lib/api'

/** Each Attachment kind's icon and name, for file lists and pickers. */
export const KIND: Record<AttachmentKind, { icon: LucideIcon; label: string }> = {
  pdf: { icon: FileText, label: 'PDF' },
  pptx: { icon: Presentation, label: 'Slides' },
  image: { icon: ImageIcon, label: 'Image' },
  video: { icon: Film, label: 'Video' },
  audio: { icon: Music, label: 'Audio' },
  other: { icon: File, label: 'File' },
}
