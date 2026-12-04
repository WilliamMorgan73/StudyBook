// The last few errors this session, for "Report a problem" and "Copy details" (#182). In memory only, and
// only error messages: never note text or request bodies.

export const MAX_ERRORS = 10
export const MAX_MESSAGE_LENGTH = 300

export interface LoggedError {
  /** ISO time. */
  at: string
  message: string
}

const errors: LoggedError[] = []

export function recordError(message: string, at: Date = new Date()): void {
  const trimmed = message.trim().replace(/\s+/g, ' ')
  if (!trimmed) return
  errors.push({
    at: at.toISOString(),
    message: trimmed.length > MAX_MESSAGE_LENGTH ? `${trimmed.slice(0, MAX_MESSAGE_LENGTH - 1)}…` : trimmed,
  })
  if (errors.length > MAX_ERRORS) errors.splice(0, errors.length - MAX_ERRORS)
}

/** Oldest first. */
export function recentErrors(): LoggedError[] {
  return [...errors]
}

export function clearErrors(): void {
  errors.length = 0
}

function describe(reason: unknown): string {
  if (reason instanceof Error) return `${reason.name}: ${reason.message}`
  return typeof reason === 'string' ? reason : String(reason)
}

/** Records uncaught errors and unhandled promise rejections (called once from main.tsx). */
export function setUpErrorLog(): void {
  window.addEventListener('error', (event) => recordError(describe(event.error ?? event.message)))
  window.addEventListener('unhandledrejection', (event) => recordError(`Unhandled: ${describe(event.reason)}`))
}
