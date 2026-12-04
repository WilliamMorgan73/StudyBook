import { describe, expect, it } from 'vitest'

import type { LoggedError } from '@/lib/errorLog'
import { ISSUES_URL, MAX_URL_LENGTH, operatingSystem, problemDetails, reportProblemUrl } from '@/lib/reportProblem'
import { APP_VERSION } from '@/lib/version'

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36'
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15'

const error = (i: number): LoggedError => ({ at: `2026-12-04T10:00:0${i % 10}.000Z`, message: `500 from /modules: boom ${i}` })

describe('reportProblem', () => {
  it('names the OS from the user agent', () => {
    expect(operatingSystem(WINDOWS)).toBe('Windows 10/11')
    expect(operatingSystem(LINUX)).toBe('Linux')
    expect(operatingSystem(MAC)).toBe('macOS 14.5')
    expect(operatingSystem('Something else')).toBe('Unknown')
  })

  it('lists the version, app, OS and recent errors', () => {
    expect(problemDetails({ errors: [error(1)], desktop: true, userAgent: WINDOWS })).toBe(
      [
        `StudyBook ${APP_VERSION} (desktop app)`,
        'OS: Windows 10/11',
        'Recent errors:',
        '- 2026-12-04T10:00:01.000Z: 500 from /modules: boom 1',
      ].join('\n'),
    )
    expect(problemDetails({ errors: [], desktop: false, userAgent: LINUX })).toContain('(web)\nOS: Linux\nRecent errors:\n- none this session')
  })

  it('opens a new issue with the details in its body', () => {
    const url = new URL(reportProblemUrl({ errors: [error(1)], desktop: true, userAgent: LINUX }))

    expect(`${url.origin}${url.pathname}`).toBe(ISSUES_URL)
    const body = url.searchParams.get('body')!
    expect(body).toContain('**What happened?**')
    expect(body).toContain(`StudyBook ${APP_VERSION} (desktop app)\nOS: Linux`)
    expect(body).toContain('boom 1')
  })

  it('drops the oldest errors to keep the link short enough', () => {
    const errors = Array.from({ length: 200 }, (_, i) => ({ ...error(i), message: `${'x'.repeat(250)} ${i}` }))

    const url = reportProblemUrl({ errors, desktop: false, userAgent: LINUX })

    expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH)
    const body = new URL(url).searchParams.get('body')!
    expect(body).toContain(' 199')
    expect(body).not.toContain(' 0\n')
  })
})
