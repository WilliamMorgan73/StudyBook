import type { ReactNode } from 'react'

import { DashboardGrid } from '@/components/dashboard/DashboardGrid'
import { DashboardWidget, type WidgetContent } from '@/components/dashboard/DashboardWidget'
import type { LayoutEditor } from '@/components/dashboard/useLayoutEditor'
import type { LayoutItem } from '@/lib/dashboardLayout'

/**
 * A page's board: its widgets on the grid, each in a `DashboardWidget` with the body, header action,
 * scrolling and settings from `content`, following the editor's layout and edit mode. The page
 * provides whatever context its widget bodies read.
 */
export function Board<Id extends string>({
  editor,
  content,
  emptyMessage,
  titleOf,
  slotOffset = 0,
}: {
  editor: LayoutEditor<Id>
  /** What each widget type shows (its page's `*_WIDGET_CONTENT`). */
  content: Record<Id, WidgetContent>
  /** Shown while editing a layout with nothing on it, before the hint to add a widget. */
  emptyMessage: string
  /** A widget's header title, when it isn't the registry's (e.g. a day agenda names its day). */
  titleOf?: (type: Id) => string | undefined
  /** Added to each widget's entrance order, for pages with something above the board that fades in first. */
  slotOffset?: number
}): ReactNode {
  const { board, layout, editing } = editor

  function renderWidget(item: LayoutItem<Id>, slot: number) {
    const { body, action, scroll, settings } = content[item.type]
    return (
      <DashboardWidget
        title={titleOf?.(item.type) ?? board.widgets[item.type].title}
        slot={slot + slotOffset}
        editing={editing}
        onRemove={() => editor.remove(item.i)}
        action={action}
        scroll={scroll}
        settings={settings}
      >
        {body}
      </DashboardWidget>
    )
  }

  return (
    <>
      {editing && layout.length === 0 && (
        <p className="py-16 text-center text-sm text-muted-foreground">
          {emptyMessage} Use <span className="font-medium text-foreground">Add widget</span> to put something on it.
        </p>
      )}
      <DashboardGrid
        widgets={board.widgets}
        layout={layout}
        scroll={editor.scroll}
        editing={editing}
        onLayoutChange={editor.setDraft}
        renderWidget={renderWidget}
      />
    </>
  )
}
