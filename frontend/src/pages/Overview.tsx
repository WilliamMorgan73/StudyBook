import { useEffect, useState } from 'react'

import { Settings } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

import { AppSettingsDialog, type SettingsCategory } from '@/components/AppSettingsDialog'
import { Board } from '@/components/dashboard/Board'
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
import { OVERVIEW_BOARD } from '@/lib/dashboardLayout'
import { saveAppSettings, useAppSettings, useModules, useYears } from '@/lib/queries'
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

  const modules = useModules()
  const appSettings = useAppSettings()
  const years = useYears()
  const calendar = useOverviewCalendar()

  const editor = useLayoutEditor(
    OVERVIEW_BOARD,
    appSettings.data?.dashboard_layout ?? null,
    appSettings.data?.dashboard_scroll ?? null,
    async ({ layout, scroll }) => {
      await saveAppSettings({ dashboard_layout: layout, dashboard_scroll: scroll ?? OVERVIEW_BOARD.defaultScroll })
    },
  )
  const { layout } = editor

  const thisYear = currentYear(years.data, appSettings.data)

  function openSettings(category: SettingsCategory) {
    setSettingsCategory(category)
    setSettingsOpen(true)
  }

  async function switchYear(yearId: number) {
    await saveAppSettings({ current_year_id: yearId })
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
            <Board
              editor={editor}
              content={OVERVIEW_WIDGET_CONTENT}
              emptyMessage="Your overview is empty."
              titleOf={(type) => (type === 'agenda' ? selectedDayLabel(calendar.selected) : undefined)}
            />
          </OverviewContext>
        )}
      </div>

      {appSettings.data && (
        <AppSettingsDialog
          settings={appSettings.data}
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          initialCategory={settingsCategory}
        />
      )}
    </div>
  )
}
