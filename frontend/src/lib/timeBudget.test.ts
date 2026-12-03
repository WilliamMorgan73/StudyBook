import { describe, expect, it } from 'vitest'

import { sessionBudget, stepBudget } from './timeBudget'

const NOW = new Date(2026, 11, 3, 10, 0)
const at = (days: number, hours = 0) => {
  const d = new Date(NOW.getTime() + (days * 24 + hours) * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}
const steps = (done: number, open: number) => [
  ...Array.from({ length: done }, () => ({ done: true })),
  ...Array.from({ length: open }, () => ({ done: false })),
]

describe('stepBudget', () => {
  it('spreads the unticked steps over the days left, rounding up', () => {
    expect(stepBudget(at(4), steps(1, 5), NOW)).toEqual({ kind: 'pace', daysLeft: 4, stepsLeft: 5, perDay: 2 })
    // Calendar days: Thursday 10:00 to Saturday 13:00 is 2, whatever the hours.
    expect(stepBudget(at(2, 3), steps(0, 3), NOW)).toEqual({ kind: 'pace', daysLeft: 2, stepsLeft: 3, perDay: 2 })
    expect(stepBudget(at(1, 3), steps(0, 3), NOW)).toEqual({ kind: 'pace', daysLeft: 1, stepsLeft: 3, perDay: 3 })
  })

  it('puts everything on today with under a day left', () => {
    expect(stepBudget(at(0, 5), steps(0, 2), NOW)).toEqual({ kind: 'today', stepsLeft: 2, hoursLeft: 5 })
    // Tomorrow morning is under a day away too.
    expect(stepBudget(at(1, -2), steps(0, 2), NOW)).toEqual({ kind: 'today', stepsLeft: 2, hoursLeft: 22 })
  })

  it('covers no steps, all done, past due and no due date', () => {
    expect(stepBudget(at(3), [], NOW)).toEqual({ kind: 'noSteps', daysLeft: 3 })
    expect(stepBudget(at(3), steps(2, 0), NOW)).toEqual({ kind: 'allDone', daysLeft: 3 })
    expect(stepBudget(at(-1), steps(0, 2), NOW)).toEqual({ kind: 'passed' })
    expect(stepBudget(null, steps(0, 2), NOW)).toEqual({ kind: 'noDueDate' })
  })
})

describe('sessionBudget', () => {
  it('counts the sessions not yet done, and the next to come', () => {
    const sessions = [
      { done: true, starts_at: at(-1) },
      { done: false, starts_at: at(-1, 2) }, // missed: still left, but not next
      { done: false, starts_at: at(2) },
      { done: false, starts_at: at(1) },
    ]
    expect(sessionBudget(at(5), sessions, NOW)).toEqual({ kind: 'sessions', daysLeft: 5, left: 3, total: 4, next: at(1) })
  })

  it('covers no plan, past and no date', () => {
    expect(sessionBudget(at(5), [], NOW)).toEqual({ kind: 'noPlan', daysLeft: 5 })
    expect(sessionBudget(at(-1), [], NOW)).toEqual({ kind: 'passed' })
    expect(sessionBudget(null, [], NOW)).toEqual({ kind: 'noDueDate' })
  })
})
