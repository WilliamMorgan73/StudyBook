// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AssignmentWidgetPreview } from '@/components/dashboard/WidgetPreview'
import { getRevisionPlanStatus, listRevisionSessions } from '@/lib/api'
import { renderWithQuery } from '@/test/renderWithQuery'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  listRevisionSessions: vi.fn(async () => []),
  getRevisionPlanStatus: vi.fn(async () => ({})),
}))

afterEach(cleanup)

function renderPreview(type: Parameters<typeof AssignmentWidgetPreview>[0]['type'], kind: 'exam' | 'coursework') {
  renderWithQuery(
    <MemoryRouter>
      <AssignmentWidgetPreview type={type} kind={kind} accent="#3366ff" settings={null} />
    </MemoryRouter>,
  )
}

describe('AssignmentWidgetPreview', () => {
  it("shows the sample exam's revision plan without fetching", async () => {
    renderPreview('revisionPlan', 'exam')
    expect(await screen.findByText('1 of 5 done')).toBeTruthy()
    expect(listRevisionSessions).not.toHaveBeenCalled()
    expect(getRevisionPlanStatus).not.toHaveBeenCalled()
  })

  it("shows the sample coursework's checklist and files", () => {
    renderPreview('checklist', 'coursework')
    expect(screen.getByText('Add Dijkstra with a binary heap')).toBeTruthy()
    cleanup()
    renderPreview('files', 'coursework')
    expect(screen.getByText('Coursework brief.pdf')).toBeTruthy()
  })
})
