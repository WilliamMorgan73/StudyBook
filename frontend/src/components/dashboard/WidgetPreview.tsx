import type { ReactNode } from 'react'

import { DashboardWidget, type WidgetContent } from '@/components/dashboard/DashboardWidget'
import { ASSIGNMENT_WIDGET_CONTENT } from '@/components/dashboard/assignmentWidgetContent'
import { MODULE_WIDGET_CONTENT } from '@/components/dashboard/moduleWidgetContent'
import { OVERVIEW_WIDGET_CONTENT } from '@/components/dashboard/overviewWidgetContent'
import { SampleAssignmentProvider, SampleModuleProvider, SampleOverviewProvider } from '@/components/dashboard/SampleBoardProviders'
import { WidgetInstanceContext } from '@/components/dashboard/widgetInstance'
import type { AppSettings, AssignmentKind } from '@/lib/api'
import { ASSIGNMENT_WIDGETS, type AssignmentWidgetId } from '@/lib/assignmentLayout'
import { fitScale, widgetPixelSize, WIDGETS, type WidgetId, type WidgetInfo } from '@/lib/dashboardLayout'
import { MODULE_WIDGETS, type ModuleWidgetId } from '@/lib/moduleLayout'

/** The preview pane's size in px, which every widget is scaled down to fit. */
const PREVIEW_PANE = { width: 352, height: 240 }

/** The most columns a preview spans. */
const PREVIEW_MAX_COLUMNS = 6

const noConfig = { id: 'preview', config: {}, setConfig: () => {} }

/**
 * One widget at its default size, filled with sample data and scaled down to fit the "Add widget"
 * menu's preview pane. Inert: a picture of the widget, not a working copy.
 */
function ScaledWidget({ info, content }: { info: WidgetInfo; content: WidgetContent }) {
  // Full-width widgets would shrink to a sliver, so they preview at half the board's width (they
  // all reflow to their width), or their narrowest if that's wider.
  const size = widgetPixelSize(Math.max(info.minW, Math.min(info.defaultW, PREVIEW_MAX_COLUMNS)), info.defaultH)
  const scale = fitScale(size, PREVIEW_PANE)
  return (
    <div
      inert
      aria-hidden
      className="grid place-items-center overflow-hidden"
      style={{ width: PREVIEW_PANE.width, height: PREVIEW_PANE.height }}
    >
      {/* Takes up only its scaled size, so it centres in the pane. */}
      <div style={{ width: size.width * scale, height: size.height * scale }}>
        <div style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <WidgetInstanceContext value={noConfig}>
            <DashboardWidget title={info.title} slot={0} editing={false} onRemove={() => {}} action={content.action} scroll={content.scroll}>
              {content.body}
            </DashboardWidget>
          </WidgetInstanceContext>
        </div>
      </div>
    </div>
  )
}

/** An Overview widget's "Add widget" preview. */
export function OverviewWidgetPreview({
  type,
  accent,
  settings,
}: {
  type: WidgetId
  accent: string
  settings: AppSettings | null
}): ReactNode {
  return (
    <SampleOverviewProvider accent={accent} settings={settings} agendaPlaced={false}>
      <ScaledWidget info={WIDGETS[type]} content={OVERVIEW_WIDGET_CONTENT[type]} />
    </SampleOverviewProvider>
  )
}

/** A module-page widget's "Add widget" preview, in the module's colour. */
export function ModuleWidgetPreview({ type, accent }: { type: ModuleWidgetId; accent: string }): ReactNode {
  return (
    <SampleModuleProvider accent={accent} dayAgendaPlaced={false}>
      <ScaledWidget info={MODULE_WIDGETS[type]} content={MODULE_WIDGET_CONTENT[type]} />
    </SampleModuleProvider>
  )
}

/** An assignment-page widget's "Add widget" preview, on the sample exam or coursework. */
export function AssignmentWidgetPreview({
  type,
  kind,
  accent,
  settings,
}: {
  type: AssignmentWidgetId
  kind: AssignmentKind
  accent: string
  settings: AppSettings | null
}): ReactNode {
  return (
    <SampleAssignmentProvider accent={accent} kind={kind} settings={settings}>
      <ScaledWidget info={ASSIGNMENT_WIDGETS[type]} content={ASSIGNMENT_WIDGET_CONTENT[type]} />
    </SampleAssignmentProvider>
  )
}
