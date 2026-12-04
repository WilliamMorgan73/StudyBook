// "Report a problem" (#182): a pre-filled GitHub issue with what a bug report needs, so a student doesn't
// have to know what to include. Only the version, OS and recent error messages (`lib/errorLog.ts`) go in.

import { openUrl } from '@tauri-apps/plugin-opener'

import { isDesktop } from '@/lib/desktop'
import { recentErrors, type LoggedError } from '@/lib/errorLog'
import { APP_VERSION } from '@/lib/version'

export const ISSUES_URL = 'https://github.com/WilliamMorgan73/StudyBook/issues/new'
/** Browsers and GitHub cope with longer URLs, but past this some get cut off. */
export const MAX_URL_LENGTH = 7000

/** "Windows 10/11", "Linux", "macOS 14.5", from the user agent. */
export function operatingSystem(userAgent: string = navigator.userAgent): string {
  if (/Windows NT 10/.test(userAgent)) return 'Windows 10/11'
  const windows = userAgent.match(/Windows NT ([\d.]+)/)
  if (windows) return `Windows NT ${windows[1]}`
  const mac = userAgent.match(/Mac OS X ([\d_]+)/)
  if (mac) return `macOS ${mac[1].replaceAll('_', '.')}`
  if (/Linux/.test(userAgent)) return 'Linux'
  return 'Unknown'
}

function errorLines(errors: LoggedError[]): string[] {
  return errors.length ? errors.map((e) => `- ${e.at}: ${e.message}`) : ['- none this session']
}

/** The facts about this install, as plain text (also what "Copy details" copies). */
export function problemDetails({
  errors = recentErrors(),
  desktop = isDesktop,
  userAgent = navigator.userAgent,
}: { errors?: LoggedError[]; desktop?: boolean; userAgent?: string } = {}): string {
  return [
    `StudyBook ${APP_VERSION} (${desktop ? 'desktop app' : 'web'})`,
    `OS: ${operatingSystem(userAgent)}`,
    'Recent errors:',
    ...errorLines(errors),
  ].join('\n')
}

function issueUrl(details: string): string {
  const body = [
    '**What happened?**',
    '',
    '',
    '**What did you expect to happen?**',
    '',
    '',
    '**Details** (filled in by StudyBook)',
    '```',
    details,
    '```',
  ].join('\n')
  return `${ISSUES_URL}?${new URLSearchParams({ body }).toString()}`
}

/** A new-issue link with the details filled in, dropping the oldest errors until it fits `MAX_URL_LENGTH`. */
export function reportProblemUrl(options: Parameters<typeof problemDetails>[0] = {}): string {
  let errors = options.errors ?? recentErrors()
  let url = issueUrl(problemDetails({ ...options, errors }))
  while (url.length > MAX_URL_LENGTH && errors.length) {
    errors = errors.slice(1)
    url = issueUrl(problemDetails({ ...options, errors }))
  }
  return url
}

/** Opens the pre-filled issue in the browser (the system browser from the desktop app). */
export async function openReportProblem(): Promise<void> {
  await openExternal(reportProblemUrl())
}

/** Opens one of StudyBook's GitHub pages; the desktop shell only allows those (`opener:allow-open-url`). */
export async function openExternal(url: string): Promise<void> {
  if (isDesktop) await openUrl(url)
  else window.open(url, '_blank', 'noopener')
}
