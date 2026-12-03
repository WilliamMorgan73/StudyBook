// The assignment page's Time budget widget (#176): the time left until the deadline against the
// work left, as a daily pace (coursework's checklist) or the revision sessions still to do (exams).

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

export type StepBudget =
  | { kind: 'noDueDate' }
  | { kind: 'passed' }
  /** No checklist yet, so there's no pace to give. */
  | { kind: 'noSteps'; daysLeft: number }
  | { kind: 'allDone'; daysLeft: number }
  /** Under a day left: everything that's left is for today. */
  | { kind: 'today'; stepsLeft: number; hoursLeft: number }
  | { kind: 'pace'; daysLeft: number; stepsLeft: number; perDay: number }

export type SessionBudget =
  | { kind: 'noDueDate' }
  | { kind: 'passed' }
  | { kind: 'noPlan'; daysLeft: number }
  | { kind: 'sessions'; daysLeft: number; left: number; total: number; next: string | null }

/**
 * Calendar days until `due`'s date (Wed → Fri is 2), as the header's countdown reads; at least 1
 * before the deadline, so a deadline later today is a day to work with.
 */
function daysUntil(due: Date, now: Date): number {
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate())
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(1, Math.round((dueDay.getTime() - today.getTime()) / DAY))
}

/** Coursework: unticked steps spread over the calendar days left, rounded up. */
export function stepBudget(dueAt: string | null, todos: { done: boolean }[], now: Date): StepBudget {
  if (dueAt === null) return { kind: 'noDueDate' }
  const due = new Date(dueAt)
  const left = due.getTime() - now.getTime()
  if (left <= 0) return { kind: 'passed' }
  const daysLeft = daysUntil(due, now)
  if (todos.length === 0) return { kind: 'noSteps', daysLeft }
  const stepsLeft = todos.filter((t) => !t.done).length
  if (stepsLeft === 0) return { kind: 'allDone', daysLeft }
  if (left < DAY) return { kind: 'today', stepsLeft, hoursLeft: Math.ceil(left / HOUR) }
  return { kind: 'pace', daysLeft, stepsLeft, perDay: Math.ceil(stepsLeft / daysLeft) }
}

/** Exams: the plan's sessions not yet ticked done, and when the next of them starts. */
export function sessionBudget(
  dueAt: string | null,
  sessions: { done: boolean; starts_at: string }[],
  now: Date,
): SessionBudget {
  if (dueAt === null) return { kind: 'noDueDate' }
  const due = new Date(dueAt)
  if (due.getTime() <= now.getTime()) return { kind: 'passed' }
  const daysLeft = daysUntil(due, now)
  if (sessions.length === 0) return { kind: 'noPlan', daysLeft }
  const left = sessions.filter((s) => !s.done)
  const upcoming = left
    .map((s) => s.starts_at)
    .filter((t) => new Date(t).getTime() > now.getTime())
    .sort()
  return { kind: 'sessions', daysLeft, left: left.length, total: sessions.length, next: upcoming[0] ?? null }
}
