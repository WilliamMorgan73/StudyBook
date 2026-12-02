import { useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'

import ReactGridLayout, {
  bottom,
  cloneLayout,
  getLayoutItem,
  moveElement,
  useContainerWidth,
  verticalCompactor,
  type Compactor,
  type Layout,
} from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'

import { DRAG_GRIP_ATTRIBUTE, DRAG_HANDLE_CLASS } from '@/components/dashboard/DashboardWidget'
import { TileControlsContext, type TileControls } from '@/components/dashboard/tileControls'
import { DURATION, nudge, playTileMotion, REFUSE, SETTLE } from '@/components/dashboard/tileMotion'
import { WidgetInstanceContext } from '@/components/dashboard/widgetInstance'
import {
  DASHBOARD_COLUMNS,
  DASHBOARD_MARGIN,
  DASHBOARD_ROWS,
  boardRows,
  cellAt,
  configureWidget,
  neighbourInDirection,
  nudgeTile,
  sameLayout,
  fitRowHeight,
  stackedOrder,
  resizeTile,
  edgeStep,
  swapTiles,
  tileAt,
  widgetHeight,
  widgetsByInstance,
  type Direction,
  type LayoutItem,
  type Tile,
  type WidgetConfig,
  type WidgetInfo,
} from '@/lib/dashboardLayout'
import { useElementSize } from '@/lib/useElementSize'

/** Narrower than this (px of page content), widgets stack in one column at their grid heights. */
const STACK_BELOW = 900

function sameWidgets(a: Layout, b: Layout): boolean {
  return a.length === b.length && a.every((item) => b.some((other) => other.i === item.i))
}

/** The drag in progress, and the widget it would swap with if dropped now. */
interface DragSession {
  id: string
  /** The layout when the drag began. */
  start: Layout
  /** The widget under the pointer (on `start`), if any. */
  target: string | null
  /** `start` with the dragged widget and the target swapped; null if that doesn't fit the board. */
  swapped: Layout | null
  /** The pointer has just left the target, so the next step restarts from `start`. */
  leftSwap: boolean
}

/** The resize in progress. */
interface ResizeSession {
  id: string
  /** The layout when the resize began. */
  start: Layout
  /** The last layout this resize produced that fit the board. */
  fit: Layout
}

/** `base` with each widget moved and sized as in `positions`, keeping its other fields (minimum sizes). */
function withPositions<T extends Tile>(base: readonly T[], positions: readonly Tile[]): T[] {
  return base.map((item) => {
    const at = positions.find((other) => other.i === item.i)
    return at ? { ...item, x: at.x, y: at.y, w: at.w, h: at.h } : { ...item }
  })
}

/** The y (px, from the grid's top) of the gap below the first screen's rows, on a scrolling board. */
function firstScreenBottom(rowHeight: number): number {
  return DASHBOARD_MARGIN + DASHBOARD_ROWS * (rowHeight + DASHBOARD_MARGIN) - DASHBOARD_MARGIN / 2
}

/** Where a mouse or touch event happened, in viewport px. */
function clientPoint(e: Event): { x: number; y: number } | null {
  if ('touches' in e) {
    const touch = (e as TouchEvent).touches[0] ?? (e as TouchEvent).changedTouches[0]
    return touch ? { x: touch.clientX, y: touch.clientY } : null
  }
  return 'clientX' in e ? { x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY } : null
}

/**
 * The usual compactor (widgets float up, and push each other out of the way), except that a move
 * which would push a widget off the bottom of the board (`rows` tall) is refused: the layout stays as it was
 * before that step of the drag or resize. While the dragged widget is over another one, the board
 * shows the two swapped instead (or the layout from before the drag, if the swap won't fit), and
 * that's what a drop there keeps. A resize squeezes the widgets in the way (see `resizeTile`),
 * always from the layout when the resize began, so shrinking back gives them their space back.
 */
function useBoardCompactor(
  /** Each widget's size limits, by instance id. */
  widgets: Record<string, WidgetInfo>,
  dragRef: RefObject<DragSession | null>,
  resizeRef: RefObject<ResizeSession | null>,
  rows: number,
): Compactor {
  const lastFit = useRef<Layout | null>(null)
  return useMemo(
    () => ({
      ...verticalCompactor,
      compact(layout, cols) {
        const resize = resizeRef.current
        const resized = resize && getLayoutItem(layout, resize.id)
        if (resize && resized) {
          const { x, y, w, h } = resized
          const out = resizeTile(widgets, resize.start, resize.id, { x, y, w, h }, rows)
          if (out) resize.fit = withPositions(resize.start, out)
          lastFit.current = cloneLayout(resize.fit)
          return cloneLayout(resize.fit)
        }
        const drag = dragRef.current
        if (drag?.target) {
          lastFit.current = cloneLayout(drag.swapped ?? drag.start)
          return cloneLayout(lastFit.current)
        }
        if (drag?.leftSwap) {
          // The grid moved the widget from the swap preview; move it from the original layout instead.
          drag.leftSwap = false
          const moved = getLayoutItem(layout, drag.id)
          const base = cloneLayout(drag.start)
          const item = getLayoutItem(base, drag.id)
          if (moved && item) layout = moveElement(base, item, moved.x, moved.y, true, false, 'vertical', cols)
          lastFit.current = cloneLayout(drag.start)
        }
        const out = verticalCompactor.compact(layout, cols)
        const previous = lastFit.current
        if (bottom(out) <= rows) {
          // Cloned both ways, since the grid moves items in place while dragging.
          lastFit.current = cloneLayout(out)
          return out
        }
        // An overflowing layout with different widgets isn't a refused move (it's a widget added
        // or removed), so it passes through.
        return previous && sameWidgets(previous, out) ? cloneLayout(previous) : out
      },
    }),
    [widgets, dragRef, resizeRef, rows],
  )
}

/**
 * Lays the widgets out on a board DASHBOARD_COLUMNS wide whose first DASHBOARD_ROWS rows are
 * stretched to fill the height it's given. A fixed board is just those rows (it scrolls only if
 * rows would get shorter than the minimum, or when stacked); a `scroll`ing one grows downwards past
 * them, and the page scrolls to reach the rest. While `editing`, widgets drag by their header and
 * resize from any edge or corner, never past the board's edges, and every move reports the new
 * layout.
 */
export function DashboardGrid<Id extends string>({
  widgets,
  layout,
  scroll = false,
  editing,
  onLayoutChange,
  renderWidget,
}: {
  /** The board's widget registry, for each widget's title and minimum size. */
  widgets: Record<Id, WidgetInfo>
  layout: LayoutItem<Id>[]
  /** The board grows downwards and scrolls instead of ending at the bottom of the screen (#106). */
  scroll?: boolean
  editing: boolean
  onLayoutChange: (layout: LayoutItem<Id>[]) => void
  /** A widget, inside its `WidgetInstanceContext` (and, while editing, its `TileControlsContext`). */
  renderWidget: (item: LayoutItem<Id>, slot: number) => ReactNode
}) {
  const { width, containerRef, mounted } = useContainerWidth()
  const [scrollerRef, { height }] = useElementSize<HTMLDivElement>()
  const dragRef = useRef<DragSession | null>(null)
  const resizeRef = useRef<ResizeSession | null>(null)
  // Keyed on which widgets are placed, not where, so moving one doesn't remake the compactor.
  const instances = JSON.stringify(layout.map(({ i, type }) => ({ i, type })))
  const limits = useMemo(
    () => widgetsByInstance(widgets, JSON.parse(instances) as Pick<LayoutItem<Id>, 'i' | 'type'>[]),
    [widgets, instances],
  )
  const rows = boardRows(scroll)
  const compactor = useBoardCompactor(limits, dragRef, resizeRef, rows)
  // The widget being dragged, the one a drop would swap it with, and whether that swap fits: the
  // target is outlined, and the dragged widget (always in view) says when it won't fit.
  const [swapHint, setSwapHint] = useState<{ id: string; target: string; fits: boolean } | null>(null)
  // Each widget's `.tile-motion` wrapper, for the drag's one-off animations (`tileMotion.ts`).
  const tileRefs = useRef(new Map<string, HTMLDivElement>())
  const stacked = mounted && width < STACK_BELOW
  // Entrance order follows reading order, whichever way the widgets are laid out.
  const order = stackedOrder(layout)
  const rowHeight = fitRowHeight(height)

  function onDrag(e: Event) {
    const drag = dragRef.current
    const point = clientPoint(e)
    const grid = containerRef.current?.getBoundingClientRect()
    if (!drag || !point || !grid) return
    // Hit-tested against the layout from before the drag, since the swap preview moves the target
    // out from under the pointer.
    const { col, row } = cellAt(point.x - grid.left, point.y - grid.top, width, rowHeight, rows)
    const target = tileAt(drag.start, col, row, drag.id)
    if (target === drag.target) return
    if (drag.target && !target) drag.leftSwap = true
    drag.target = target
    const swapped = target ? swapTiles(drag.start, drag.id, target, rows) : null
    drag.swapped = swapped && withPositions(drag.start, swapped)
    setSwapHint(target ? { id: drag.id, target, fits: swapped !== null } : null)
    // The tile sliding aside to make room wobbles as it lands; a refused drop shakes its head.
    if (target && swapped) {
      const tile = tileRefs.current.get(target)
      playTileMotion(tile, nudge(tile?.offsetWidth ?? 0), DURATION.nudge)
    }
    else if (target) playTileMotion(tileRefs.current.get(drag.id), REFUSE, DURATION.refuse)
  }

  function endDrag() {
    const dropped = dragRef.current?.id
    dragRef.current = null
    setSwapHint(null)
    // Down from the lift with a small overshoot.
    if (dropped) playTileMotion(tileRefs.current.get(dropped), SETTLE, DURATION.settle)
  }

  // What the keyboard and the "Swap with…" menu did, for screen readers.
  const [announcement, setAnnouncement] = useState('')
  const titleOf = (id: string) => limits[id]?.title ?? ''

  function apply(next: LayoutItem<Id>[] | null, done: string, refused: string) {
    if (next && !sameLayout(next, layout)) {
      onLayoutChange(next)
      setAnnouncement(done)
    } else {
      setAnnouncement(refused)
    }
  }

  function swap(id: string, other: string) {
    apply(swapTiles(layout, id, other, rows), `${titleOf(id)} swapped with ${titleOf(other)}`, `${titleOf(other)} won’t fit there`)
  }

  function controlsFor(id: string): TileControls {
    return {
      move(dir: Direction) {
        const other = neighbourInDirection(layout, id, dir)
        if (other) swap(id, other)
        else if (dir === 'left' || dir === 'right')
          apply(nudgeTile(layout, id, dir === 'left' ? -1 : 1), `${titleOf(id)} moved ${dir}`, `${titleOf(id)} can’t move ${dir}`)
        else setAnnouncement(`Nothing ${dir === 'up' ? 'above' : 'below'} ${titleOf(id)}`)
      },
      resize(dir: Direction, mode: 'grow' | 'shrink') {
        const item = layout.find((other) => other.i === id)
        if (!item) return
        const { minW, minH } = limits[id]
        const to = edgeStep(item, dir, mode)
        if (to.w < minW || to.h < minH) {
          setAnnouncement(`${titleOf(id)} is at its smallest ${to.w < minW ? 'width' : 'height'}`)
          return
        }
        // A widget is at most one screen tall, even on a board that scrolls.
        const offBoard =
          to.x < 0 || to.y < 0 || to.x + to.w > DASHBOARD_COLUMNS || to.y + to.h > rows || to.h > DASHBOARD_ROWS
        const next = offBoard ? null : resizeTile(limits, layout, id, to, rows)
        const sized = next?.find((other) => other.i === id)
        apply(next, sized ? `${titleOf(id)} ${sized.w} wide, ${sized.h} tall` : '', mode === 'grow' ? `${titleOf(id)} can’t grow ${dir}` : `${titleOf(id)} can’t shrink from the ${dir}`)
      },
      swapOptions: () =>
        layout
          .filter((other) => other.i !== id)
          .map((other) => ({ id: other.i, title: titleOf(other.i), fits: swapTiles(layout, id, other.i, rows) !== null })),
      swapWith: (other: string) => swap(id, other),
    }
  }

  // Settings change only while editing, through the draft like every other edit.
  function renderInstance(item: LayoutItem<Id>, slot: number) {
    const instance = {
      id: item.i,
      config: item.config ?? {},
      setConfig: (config: WidgetConfig) => onLayoutChange(configureWidget(layout, item.i, config)),
    }
    return <WidgetInstanceContext value={instance}>{renderWidget(item, slot)}</WidgetInstanceContext>
  }

  return (
    // Bleeds into the page padding by one grid margin, so the grid's own padding lines up with it.
    // The tint while editing marks the board's edges.
    <div
      ref={scrollerRef}
      className={`-m-4 h-[calc(100%+2rem)] overflow-y-auto rounded-2xl transition-colors ${editing ? 'bg-muted/50' : ''}`}
    >
      <div ref={containerRef} className="relative">
        {scroll && editing && !stacked && mounted && height > 0 && (
          // Where the first screen ends, so it's clear what shows without scrolling. Before the grid,
          // so the widgets paint over it and it only shows in the gaps.
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-4 border-t border-dashed border-muted-foreground/50"
            style={{ top: firstScreenBottom(rowHeight) }}
          />
        )}
        {mounted &&
          height > 0 &&
          (stacked ? (
            <div className="flex flex-col gap-6 p-6">
              {order.map((item, slot) => (
                <div key={item.i} style={{ height: widgetHeight(item.h) }}>
                  {renderInstance(item, slot)}
                </div>
              ))}
            </div>
          ) : (
            <ReactGridLayout
              width={width}
              layout={layout.map(({ i, x, y, w, h }) => ({
                i,
                x,
                y,
                w,
                h,
                minW: limits[i].minW,
                minH: limits[i].minH,
                maxH: DASHBOARD_ROWS,
              }))}
              gridConfig={{
                cols: DASHBOARD_COLUMNS,
                rowHeight,
                maxRows: rows,
                margin: [DASHBOARD_MARGIN, DASHBOARD_MARGIN],
                containerPadding: [DASHBOARD_MARGIN, DASHBOARD_MARGIN],
              }}
              compactor={compactor}
              // Buttons in the header don't start a drag, except the grip.
              dragConfig={{
                enabled: editing,
                // A scrolling board lets a widget go below the last row, into the space under it.
                bounded: !scroll,
                handle: `.${DRAG_HANDLE_CLASS}`,
                cancel: `button:not([${DRAG_GRIP_ATTRIBUTE}])`,
              }}
              resizeConfig={{ enabled: editing, handles: ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw'] }}
              onDragStart={(current, item) => {
                if (item) dragRef.current = { id: item.i, start: cloneLayout(current), target: null, swapped: null, leftSwap: false }
              }}
              onDrag={(_layout, _old, _item, _placeholder, e) => onDrag(e)}
              onDragStop={endDrag}
              onResizeStart={(current, item) => {
                if (item) resizeRef.current = { id: item.i, start: cloneLayout(current), fit: cloneLayout(current) }
              }}
              onResizeStop={() => {
                resizeRef.current = null
              }}
              onLayoutChange={(next: Layout) => {
                if (editing) onLayoutChange(withPositions(layout, next))
              }}
              className="dashboard-grid"
            >
              {layout.map((item) => {
                const target = swapHint?.target === item.i
                const wontFit = swapHint?.id === item.i && !swapHint.fits
                return (
                  <div
                    key={item.i}
                    className={target ? `rounded-xl ring-2 ${swapHint.fits ? 'ring-primary' : 'ring-destructive'}` : undefined}
                  >
                    {/* Lifts while dragged (index.css) and carries the drag's one-off animations. */}
                    <div
                      className="tile-motion relative h-full"
                      ref={(el) => {
                        if (el) tileRefs.current.set(item.i, el)
                        else tileRefs.current.delete(item.i)
                      }}
                    >
                      <TileControlsContext.Provider value={editing ? controlsFor(item.i) : null}>
                        {renderInstance(item, order.indexOf(item))}
                      </TileControlsContext.Provider>
                      {wontFit && (
                        <div className="pointer-events-none absolute inset-0 grid place-items-center">
                          <span className="rounded-full bg-destructive px-3 py-1 text-xs font-medium text-white shadow">
                            Won’t fit
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </ReactGridLayout>
          ))}
        {scroll && editing && !stacked && mounted && height > 0 && (
          // Room below the last row to drag widgets into.
          <div aria-hidden style={{ height: Math.round(height / 2) }} />
        )}
      </div>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  )
}
