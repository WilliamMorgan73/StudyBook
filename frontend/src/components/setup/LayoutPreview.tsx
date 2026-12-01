import { DashboardGrid } from '@/components/dashboard/DashboardGrid'
import { DashboardWidget } from '@/components/dashboard/DashboardWidget'
import { useModuleData } from '@/components/dashboard/moduleContext'
import { MODULE_WIDGET_CONTENT } from '@/components/dashboard/moduleWidgetContent'
import { useOverview } from '@/components/dashboard/overviewContext'
import { OVERVIEW_WIDGET_CONTENT } from '@/components/dashboard/overviewWidgetContent'
import { SampleModuleProvider, SampleOverviewProvider } from '@/components/dashboard/SampleBoardProviders'
import { selectedDayLabel } from '@/components/dashboard/useOverviewCalendar'
import { ModuleBanner } from '@/components/ModuleBanner'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { AppSettings } from '@/lib/api'
import { WIDGETS, type LayoutItem, type WidgetId } from '@/lib/dashboardLayout'
import { normalizeBanner } from '@/lib/moduleBanner'
import { MODULE_WIDGETS, type ModuleWidgetId } from '@/lib/moduleLayout'

/**
 * A full-size, read-only look at a module page or the Overview with `layout`, filled with sample
 * data (`lib/sampleData.ts`) instead of the user's. Inert, so nothing in it can be clicked or saved.
 */
export function LayoutPreviewDialog({
  open,
  onOpenChange,
  page,
  layout,
  accent,
  label,
  settings,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  page: 'module' | 'overview'
  layout: LayoutItem<string>[]
  /** The first module's colour, so the sample module looks like theirs. */
  accent: string
  /** The layout's name, for the title. */
  label: string
  settings: AppSettings
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(90vh,60rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,90rem)]">
        <DialogHeader className="border-b px-5 py-3">
          <DialogTitle>
            {label} {page === 'module' ? 'module page' : 'Overview'}
          </DialogTitle>
          <DialogDescription>Sample data, to show how the layout fills up. Nothing here is saved.</DialogDescription>
        </DialogHeader>
        {open && (
          // inert: a picture of the page, not a working copy of it.
          <div inert className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
            {page === 'module' ? (
              <SampleModuleProvider
                accent={accent}
                dayAgendaPlaced={layout.some((item) => item.type === 'dayAgenda')}
              >
                <ModulePreview layout={layout as LayoutItem<ModuleWidgetId>[]} />
              </SampleModuleProvider>
            ) : (
              <SampleOverviewProvider
                accent={accent}
                settings={settings}
                agendaPlaced={layout.some((item) => item.type === 'agenda')}
              >
                <OverviewPreview layout={layout as LayoutItem<WidgetId>[]} />
              </SampleOverviewProvider>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ModulePreview({ layout }: { layout: LayoutItem<ModuleWidgetId>[] }) {
  const { module, selectedDay } = useModuleData()
  return (
    <>
      <ModuleBanner module={module} config={normalizeBanner(null)} editing={false} onCustomise={() => {}} />
      <div className="min-h-0 flex-1 px-6 py-4">
        <DashboardGrid
          widgets={MODULE_WIDGETS}
          layout={layout}
          editing={false}
          onLayoutChange={() => {}}
          renderWidget={(item, slot) => {
            const { body, action, scroll } = MODULE_WIDGET_CONTENT[item.type]
            return (
              <DashboardWidget
                title={item.type === 'dayAgenda' ? selectedDayLabel(selectedDay) : MODULE_WIDGETS[item.type].title}
                slot={slot + 1}
                editing={false}
                onRemove={() => {}}
                action={action}
                scroll={scroll}
              >
                {body}
              </DashboardWidget>
            )
          }}
        />
      </div>
    </>
  )
}

function OverviewPreview({ layout }: { layout: LayoutItem<WidgetId>[] }) {
  const { calendar } = useOverview()
  return (
    <div className="min-h-0 flex-1 px-6 py-4">
      <DashboardGrid
        widgets={WIDGETS}
        layout={layout}
        editing={false}
        onLayoutChange={() => {}}
        renderWidget={(item, slot) => {
          const { body, scroll } = OVERVIEW_WIDGET_CONTENT[item.type]
          return (
            <DashboardWidget
              title={item.type === 'agenda' ? selectedDayLabel(calendar.selected) : WIDGETS[item.type].title}
              slot={slot}
              editing={false}
              onRemove={() => {}}
              scroll={scroll}
            >
              {body}
            </DashboardWidget>
          )
        }}
      />
    </div>
  )
}
