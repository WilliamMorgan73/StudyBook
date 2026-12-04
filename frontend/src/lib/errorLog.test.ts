import { afterEach, describe, expect, it } from 'vitest'

import { clearErrors, MAX_ERRORS, MAX_MESSAGE_LENGTH, recentErrors, recordError } from '@/lib/errorLog'

const AT = new Date('2026-12-04T10:00:00Z')

describe('errorLog', () => {
  afterEach(clearErrors)

  it('keeps the newest errors, oldest first', () => {
    for (let i = 1; i <= MAX_ERRORS + 2; i++) recordError(`Error ${i}`, AT)

    const errors = recentErrors()
    expect(errors).toHaveLength(MAX_ERRORS)
    expect(errors[0].message).toBe('Error 3')
    expect(errors.at(-1)).toEqual({ at: '2026-12-04T10:00:00.000Z', message: `Error ${MAX_ERRORS + 2}` })
  })

  it('squashes whitespace, cuts long messages and skips empty ones', () => {
    recordError('  ')
    recordError('one\n   two')
    recordError('x'.repeat(MAX_MESSAGE_LENGTH + 50))

    const [first, second] = recentErrors()
    expect(first.message).toBe('one two')
    expect(second.message).toHaveLength(MAX_MESSAGE_LENGTH)
    expect(second.message.endsWith('…')).toBe(true)
  })
})
