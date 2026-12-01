import { useEffect, useState } from 'react'

import { Settings } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

import { AppSettingsDialog, type SettingsCategory } from '@/components/AppSettingsDialog'
import { DashboardGrid } from '@/components/dashboard/DashboardGrid'
import { DashboardWidget } from '@/components/dashboard/DashboardWidget'
import { LayoutEditControls } from '@/components/dashboard/LayoutEditControls'
import { OVERVIEW_WIDGET_CONTENT } from '@/components/dashboard/overviewWidgetContent'
import { OverviewContext, type OverviewData } from '@/components/dashboard/overviewContext'
import { useLayoutEditor } from '@/components/dashboard/useLayoutEditor'
import { OverviewWidgetPreview } from '@/components/dashboard/WidgetPreview'
import { selectedDayLabel, useOverviewCalendar } from '@/components/dashboard/useOverviewCalendar'
import { Logo } from '@/components/Logo'
import { PageHeader } from '@/components/PageHeader'
import { ServerOfflineState } from '@/components/ServerOfflineState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { YearSwitcher } from '@/components/YearSwitcher'
import { MODULE_COLOR_SWATCHES } from '@/lib/colors'
import { onSettingsRequest, wantsSettings } from '@/lib/commandPalette'
import { getAppSettings, listModules, listYears, updateAppSettings } from '@/lib/api'
import { OVERVIEW_BOARD, WIDGETS, type LayoutItem, type WidgetId } from '@/lib/dashboardLayout'
import { useAsync } from '@/lib/useAsync'
import { currentYear, modulesInYear } from '@/lib/years'


export function Overview() {
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategory>('appearance')
  const location = useLocation()
  const navigate = useNavigate()
  // The command palette's "Open settings" from another page lands here with this state.
  const [settingsOpen, setSettingsOpen] = useState(() => wantsSettings(location.state))
  // Clear it, so Back or a reload doesn't open Settings again.
  useEffect(() => {
    if (wantsSettings(location.state)) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])
  // From the palette while already here.
  useEffect(
    () =>
      onSettingsRequest(() => {
        setSettingsCategory('appearance')
        setSettingsOpen(true)
      }),
    [],
  )

  const modules = useAsync(() => listModules(), [])
  const appSettings = useAsync(() => getAppSettings(), [])
  const years = useAsync(() => listYears(), [])
  const calendar = useOverviewCalendar()

  const editor = useLayoutEditor(OVERVIEW_BOARD, appSettings.data?.dashboard_layout ?? null, async (layout) => {
    await updateAppSettings({ dashboard_layout: layout })
    await appSettings.refetch()
  })
  const { layout, editing } = editor

  const thisYear = currentYear(years.data, appSettings.data)

  function openSettings(category: SettingsCategory) {
    setSettingsCategory(category)
    setSettingsOpen(true)
  }

  async function switchYear(yearId: number) {
    await updateAppSettings({ current_year_id: yearId })
    await Promise.all([appSettings.refetch(), modules.refetch()])
  }

  const overview: OverviewData = {
    modules: modulesInYear(modules, years, thisYear),
    allModules: modules,
    appSettings: appSettings.data,
    years: years.data,
    currentYear: thisYear,
    switchYear,
    calendar,
    agendaPlaced: layout.some((item) => item.type === 'agenda'),
    moduleName: (id) => modules.data?.find((m) => m.id === id)?.name ?? 'Unknown module',
    moduleColor: (id) => modules.data?.find((m) => m.id === id)?.color ?? 'var(--muted-foreground)',
  }

  function renderWidget(item: LayoutItem<WidgetId>, slot: number) {
    const { body, scroll, settings } = OVERVIEW_WIDGET_CONTENT[item.type]
    return (
      <DashboardWidget
        title={item.type === 'agenda' ? selectedDayLabel(calendar.selected) : WIDGETS[item.type].title}
        slot={slot}
        editing={editing}
        onRemove={() => editor.remove(item.i)}
        scroll={scroll}
        settings={settings}
      >
        {body}
      </DashboardWidget>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Logo />
            <span className="text-lg font-semibold">StudyBook</span>
            {years.data && years.data.length > 0 && (
              <YearSwitcher
                years={years.data}
                current={thisYear}
                onSwitch={(id) => void switchYear(id)}
                onManage={() => openSettings('years')}
              />
            )}
          </div>
        }
        right={
          <LayoutEditControls
            editor={editor}
            menuLabel="Add to your overview"
            disabled={appSettings.data === null}
            renderPreview={(type) => (
              <OverviewWidgetPreview
                type={type}
                accent={modules.data?.[0]?.color ?? MODULE_COLOR_SWATCHES[0]}
                settings={appSettings.data}
              />
            )}
          >
            <Button variant="ghost" size="sm" onClick={() => openSettings('appearance')}>
              <Settings /> Settings
            </Button>
          </LayoutEditControls>
        }
      />

      <div className="min-h-0 flex-1 px-6 py-4">
        {appSettings.data === null && appSettings.loading ? (
          <Skeleton className="h-full w-full rounded-xl" />
        ) : appSettings.data === null ? (
          <div className="flex h-full items-center justify-center">
            <ServerOfflineState
              onRetry={() =>
                Promise.all([appSettings.refetch(), years.refetch(), modules.refetch(), calendar.calendar.refetch()])
              }
            />
          </div>
        ) : (
          <OverviewContext value={overview}>
            {editing && layout.length === 0 && (
              <p className="py-16 text-center text-sm text-muted-foreground">
                Your overview is empty. Use <span className="font-medium text-foreground">Add widget</span> to put
                something on it.
              </p>
            )}
            <DashboardGrid
              widgets={WIDGETS}
              layout={layout}
              editing={editing}
              onLayoutChange={editor.setDraft}
              renderWidget={renderWidget}
            />
          </OverviewContext>
        )}
      </div>

      {appSettings.data && (
        <AppSettingsDialog
          settings={appSettings.data}
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          onChanged={appSettings.refetch}
          onCalendarChanged={calendar.calendar.refetch}
          onYearsChanged={() => void Promise.all([years.refetch(), modules.refetch()])}
          initialCategory={settingsCategory}
        />
      )}
    </div>
  )
}
