import type { SearchSnippet } from '@/lib/api'

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
/** The shortcut as shown on this platform. */
export const PALETTE_SHORTCUT = IS_MAC ? '⌘K' : 'Ctrl K'

const OPEN_EVENT = 'studybook:open-command-palette'

/** Opens the command palette (`components/CommandPalette.tsx`), e.g. from the header's search button. */
export function openCommandPalette(): void {
  window.dispatchEvent(new Event(OPEN_EVENT))
}

export function onOpenCommandPalette(handler: () => void): () => void {
  window.addEventListener(OPEN_EVENT, handler)
  return () => window.removeEventListener(OPEN_EVENT, handler)
}

/** Ctrl+K, or ⌘K on a Mac, with no other modifier. */
export function isPaletteShortcut(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>, mac: boolean): boolean {
  return e.key.toLowerCase() === 'k' && (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.shiftKey && !e.altKey
}

/** The snippet cut into plain and highlighted runs, in order. */
export function snippetParts(snippet: SearchSnippet): { text: string; marked: boolean }[] {
  const parts: { text: string; marked: boolean }[] = []
  let at = 0
  for (const [start, end] of snippet.highlights) {
    if (start < at) continue
    if (start > at) parts.push({ text: snippet.text.slice(at, start), marked: false })
    parts.push({ text: snippet.text.slice(start, end), marked: true })
    at = end
  }
  if (at < snippet.text.length) parts.push({ text: snippet.text.slice(at), marked: false })
  return parts
}

/** State the palette passes when it sends you to the Overview to open Settings. */
export interface OpenSettingsState {
  openSettings: true
}

export function wantsSettings(state: unknown): state is OpenSettingsState {
  return typeof state === 'object' && state !== null && (state as OpenSettingsState).openSettings === true
}

const SETTINGS_EVENT = 'studybook:open-settings'

/** Asks the Overview, already on screen, to open Settings. */
export function requestSettings(): void {
  window.dispatchEvent(new Event(SETTINGS_EVENT))
}

export function onSettingsRequest(handler: () => void): () => void {
  window.addEventListener(SETTINGS_EVENT, handler)
  return () => window.removeEventListener(SETTINGS_EVENT, handler)
}
