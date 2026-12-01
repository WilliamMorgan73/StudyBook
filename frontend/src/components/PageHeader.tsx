import type { ReactNode } from 'react'

import { Search } from 'lucide-react'

import { WindowControls } from '@/components/WindowControls'
import { openCommandPalette, PALETTE_SHORTCUT } from '@/lib/commandPalette'
import { isDesktop } from '@/lib/desktop'
import { cn } from '@/lib/utils'

/**
 * The bar across the top of every page. In the desktop shell it also stands in for the OS title bar:
 * dragging any non-interactive part moves the window, double-clicking maximises, and the window
 * controls sit at its right end.
 */
export function PageHeader({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <header
      data-tauri-drag-region="deep"
      className={cn('flex h-12 shrink-0 items-center justify-between gap-4 border-b bg-card px-6', isDesktop && 'pr-3')}
    >
      <div className="flex min-w-0 items-center gap-3">{left}</div>
      <div className="flex shrink-0 items-center gap-2">
        <SearchButton />
        {right}
        <WindowControls className="ml-1 border-l pl-2" />
      </div>
    </header>
  )
}

/** Opens the command palette, and shows its shortcut for anyone who doesn't know it. */
function SearchButton() {
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      aria-label="Search"
      aria-keyshortcuts={PALETTE_SHORTCUT === '⌘K' ? 'Meta+K' : 'Control+K'}
      className="flex h-8 w-52 items-center gap-2 rounded-md border bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 text-left">Search…</span>
      <kbd className="rounded border bg-muted px-1.5 font-sans text-[0.7rem]">{PALETTE_SHORTCUT}</kbd>
    </button>
  )
}
