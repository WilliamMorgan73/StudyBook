import { useState, type ReactNode } from 'react'

import { ArrowDownToLine, Check, LayoutDashboard, Plus, RotateCcw } from 'lucide-react'

import type { LayoutEditor } from '@/components/dashboard/useLayoutEditor'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { sameLayout } from '@/lib/dashboardLayout'

/**
 * Page-header buttons for a dashboard board: "Edit layout" (then `children`, the page's other
 * buttons) normally; Add widget, Grow downwards, Reset, Cancel and Done while editing.
 */
export function LayoutEditControls<Id extends string>({
  editor,
  menuLabel,
  disabled = false,
  editingActions,
  renderPreview,
  children,
}: {
  editor: LayoutEditor<Id>
  /** Heading of the "Add widget" menu. */
  menuLabel: string
  /** Disables "Edit layout", e.g. while the saved layout is still loading. */
  disabled?: boolean
  children?: ReactNode
  /** Extra buttons shown while editing, before Reset. */
  editingActions?: ReactNode
  /**
   * A widget filled with sample data, shown beside the "Add widget" menu for the item under the
   * pointer or keyboard focus.
   */
  renderPreview?: (type: Id) => ReactNode
}) {
  const { board, layout, addable, saving } = editor
  // The item the preview shows; falls back to the first, e.g. once the shown one has been added.
  const [previewing, setPreviewing] = useState<Id | null>(null)
  const preview = previewing !== null && addable.includes(previewing) ? previewing : addable[0]

  if (!editor.editing) {
    return (
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={editor.start} disabled={disabled}>
          <LayoutDashboard /> Edit layout
        </Button>
        {children}
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      {editor.saveError && <span className="text-sm text-destructive">{editor.saveError}</span>}
      <DropdownMenu onOpenChange={(open) => open && setPreviewing(null)}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={addable.length === 0}>
            <Plus /> Add widget
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className={renderPreview ? 'flex max-h-[min(34rem,80vh)] w-auto gap-1 overflow-hidden p-0' : 'w-72'}
        >
          <div className={renderPreview ? 'w-72 shrink-0 overflow-y-auto p-1' : undefined}>
            <DropdownMenuLabel>{menuLabel}</DropdownMenuLabel>
            {addable.map((type) => {
              const fits = editor.canAdd(type)
              return (
                <DropdownMenuItem
                  key={type}
                  disabled={!fits}
                  onSelect={() => editor.add(type)}
                  // Radix focuses the highlighted item, so arrow keys move the preview too.
                  onFocus={() => setPreviewing(type)}
                  // Disabled items take no focus, but still preview what they'd look like.
                  onPointerMove={() => setPreviewing(type)}
                  data-previewing={renderPreview && type === preview ? '' : undefined}
                  className="flex-col items-start gap-0 data-disabled:pointer-events-auto data-previewing:bg-accent/50"
                >
                  <span>{board.widgets[type].title}</span>
                  <span className="text-xs text-muted-foreground">
                    {fits ? board.widgets[type].description : 'No room left. Shrink or remove a widget first.'}
                  </span>
                </DropdownMenuItem>
              )
            })}
          </div>
          {renderPreview && preview !== undefined && (
            <div className="flex shrink-0 flex-col gap-2 border-l bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Preview · sample data</p>
              <div key={preview}>{renderPreview(preview)}</div>
            </div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant={editor.scroll ? 'secondary' : 'ghost'}
        size="sm"
        aria-pressed={editor.scroll}
        disabled={editor.scroll && !editor.canStopScrolling}
        title={
          !editor.scroll
            ? 'Let this board scroll, so widgets can go below the first screen.'
            : editor.canStopScrolling
              ? 'This board scrolls. Turn off to fit it on one screen again (widgets below are squeezed on).'
              : 'Too many widgets to fit on one screen. Remove some to turn this off.'
        }
        onClick={() => editor.setScroll(!editor.scroll)}
      >
        <ArrowDownToLine /> Grow downwards
      </Button>
      {editingActions}
      <Button
        variant="ghost"
        size="sm"
        onClick={editor.reset}
        disabled={sameLayout(layout, board.defaultLayout) && editor.scroll === board.defaultScroll}
      >
        <RotateCcw /> Reset
      </Button>
      <Button variant="ghost" size="sm" onClick={editor.cancel} disabled={saving}>
        Cancel
      </Button>
      <Button
        size="sm"
        onClick={editor.save}
        // An empty layout would load back as the default, so ask for at least one widget.
        disabled={saving || layout.length === 0}
      >
        <Check /> Done
      </Button>
    </div>
  )
}
