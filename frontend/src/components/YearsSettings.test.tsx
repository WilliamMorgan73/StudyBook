// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { deleteYear, listYears, reorderYears, updateYear, type Year } from '@/lib/api'
import { renderWithQuery } from '@/test/renderWithQuery'

import { YearsSettings } from './YearsSettings'

const toastError = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }) }))

const year = (id: number, name: string, extra: Partial<Year> = {}): Year => ({
  id,
  name,
  position: id - 1,
  weighting: null,
  credit_cap: null,
  module_count: 0,
  credits_used: 0,
  ...extra,
})

const YEARS = [year(1, 'Year 1'), year(2, 'Year 2', { weighting: 33, module_count: 4 }), year(3, 'Year 3', { weighting: 67 })]

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  listYears: vi.fn(async () => YEARS),
  reorderYears: vi.fn(async () => YEARS),
  updateYear: vi.fn(async () => YEARS[0]),
  deleteYear: vi.fn(async () => {
    throw new Error('Move or delete its 4 modules first')
  }),
}))

describe('YearsSettings', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => cleanup())

  it('lists the years in order, marks the current one and totals the weightings', async () => {
    renderWithQuery(<YearsSettings currentYearId={2} />)

    const names = await screen.findAllByRole('textbox', { name: 'Year name' })
    expect(names.map((input) => (input as HTMLInputElement).value)).toEqual(['Year 1', 'Year 2', 'Year 3'])
    expect(screen.getByText('Current').closest('li')?.querySelector('input')?.value).toBe('Year 2')
    expect(screen.getByText('Weightings total 100%.')).not.toBeNull()
  })

  it('moves a year down by sending the whole new order', async () => {
    renderWithQuery(<YearsSettings currentYearId={1} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Move Year 1 down' }))

    await waitFor(() => expect(reorderYears).toHaveBeenCalledWith([2, 1, 3]))
    // The shared years query refetches after the save.
    await waitFor(() => expect(listYears).toHaveBeenCalledTimes(2))
    expect((screen.getByRole('button', { name: 'Move Year 1 up' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('saves a cleared weighting as null on blur', async () => {
    renderWithQuery(<YearsSettings currentYearId={1} />)
    const weighting = await screen.findByRole('spinbutton', { name: 'Year 2 weighting (%)' })

    fireEvent.change(weighting, { target: { value: '' } })
    fireEvent.blur(weighting)

    await waitFor(() => expect(updateYear).toHaveBeenCalledWith(2, { weighting: null }))
  })

  it('shows why a delete was refused', async () => {
    renderWithQuery(<YearsSettings currentYearId={1} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Year 2' }))

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Move or delete its 4 modules first'))
    expect(deleteYear).toHaveBeenCalledWith(2)
  })
})
