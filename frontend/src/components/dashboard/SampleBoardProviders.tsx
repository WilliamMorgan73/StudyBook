import { useMemo, useState, type ReactNode } from 'react'

import { ModuleContext, type ModuleData } from '@/components/dashboard/moduleContext'
import { OverviewContext, type OverviewData } from '@/components/dashboard/overviewContext'
import { useOverviewCalendar } from '@/components/dashboard/useOverviewCalendar'
import type { AppSettings } from '@/lib/api'
import { buildSampleData, SampleDataContext, useSampleData, type SampleData } from '@/lib/sampleData'
import type { AsyncState } from '@/lib/useAsync'

function loaded<T>(data: T): AsyncState<T> {
  return { data, error: null, loading: false, refetch: async () => {} }
}

const noop = async (..._args: unknown[]) => {}

function useSample(accent: string): SampleData {
  return useMemo(() => buildSampleData(new Date(), accent), [accent])
}

/**
 * Sample data (`lib/sampleData.ts`) for a module page's widgets: `SampleDataContext` and a
 * `ModuleContext` built from it, so the widgets inside show the sample module instead of fetching.
 */
export function SampleModuleProvider({
  accent,
  dayAgendaPlaced,
  children,
}: {
  /** The sample module's colour. */
  accent: string
  /** As `ModuleData.dayAgendaPlaced`. */
  dayAgendaPlaced: boolean
  children: ReactNode
}) {
  const sample = useSample(accent)
  const [selectedDay, setSelectedDay] = useState(() => new Date())
  const data: ModuleData = {
    module: sample.module,
    refetch: noop,
    weekSessions: loaded(sample.revisionSessions),
    upcomingSessions: loaded(sample.revisionSessions),
    setRevisionDone: noop,
    selectedDay,
    setSelectedDay,
    dayAgendaPlaced,
  }
  return (
    <SampleDataContext value={sample}>
      <ModuleContext value={data}>{children}</ModuleContext>
    </SampleDataContext>
  )
}

/** Sample data for the Overview's widgets: `SampleDataContext` and an `OverviewContext` built from it. */
export function SampleOverviewProvider({
  accent,
  settings,
  agendaPlaced,
  children,
}: {
  /** The first sample module's colour. */
  accent: string
  settings: AppSettings | null
  /** As `OverviewData.agendaPlaced`. */
  agendaPlaced: boolean
  children: ReactNode
}) {
  const sample = useSample(accent)
  return (
    <SampleDataContext value={sample}>
      <SampleOverviewData settings={settings} agendaPlaced={agendaPlaced}>
        {children}
      </SampleOverviewData>
    </SampleDataContext>
  )
}

/** Inside `SampleDataContext`, so the calendar hook reads the sample calendar. */
function SampleOverviewData({
  settings,
  agendaPlaced,
  children,
}: {
  settings: AppSettings | null
  agendaPlaced: boolean
  children: ReactNode
}) {
  const sample = useSampleData()!
  const calendar = useOverviewCalendar()
  const data: OverviewData = {
    modules: loaded(sample.modules),
    allModules: loaded(sample.modules),
    appSettings: settings,
    // The sample years have no credit cap, which would hide the sample's "Add module" tile.
    years: sample.years,
    currentYear: sample.years.find((y) => y.id === sample.currentYearId) ?? null,
    switchYear: noop,
    calendar,
    agendaPlaced,
    moduleName: (id) => sample.modules.find((m) => m.id === id)?.name ?? 'Unknown module',
    moduleColor: (id) => sample.modules.find((m) => m.id === id)?.color ?? 'var(--muted-foreground)',
  }
  return <OverviewContext value={data}>{children}</OverviewContext>
}
