// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { ModuleContext, type ModuleData } from '@/components/dashboard/moduleContext'
import { FlashcardsWidget } from '@/components/dashboard/ModuleWidgets'
import { buildSampleData } from '@/lib/sampleData'
import type { AsyncState } from '@/lib/useAsync'

const idle = <T,>(): AsyncState<T> => ({ data: null, error: null, loading: false, refetch: async () => {} })

function renderWidget(paused: boolean) {
  const sample = buildSampleData(new Date(2026, 10, 2, 9), '#3366ff')
  const data: ModuleData = {
    module: { ...sample.module, flashcards_paused: paused },
    refetch: async () => {},
    weekSessions: idle(),
    upcomingSessions: idle(),
    setRevisionDone: async () => {},
    selectedDay: new Date(2026, 10, 2),
    setSelectedDay: () => {},
    dayAgendaPlaced: false,
  }
  return render(
    <MemoryRouter>
      <ModuleContext value={data}>
        <FlashcardsWidget />
      </ModuleContext>
    </MemoryRouter>,
  )
}

describe('FlashcardsWidget', () => {
  afterEach(() => cleanup())

  it("marks a paused module's cards, and still offers them to study", () => {
    renderWidget(true)
    expect(screen.getByText('Paused')).not.toBeNull()
    // Each topic's name still studies it ("study anyway").
    expect(screen.getAllByTitle(/^Study /).length).toBeGreaterThan(0)
  })

  it('shows no badge while the flashcards are on', () => {
    renderWidget(false)
    expect(screen.queryByText('Paused')).toBeNull()
  })
})
