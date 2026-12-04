import createClient from 'openapi-fetch'

import { recordError } from '@/lib/errorLog'

import type { components, paths } from './api.gen'

/** A backend schema by name, from the generated `api.gen.ts` (`pnpm gen:api`). */
type Schema<K extends keyof components['schemas']> = components['schemas'][K]

const API_BASE = '/api'

export type AssignmentKind = Schema<'AssignmentKind'>

export type AssignmentStatus = Schema<'AssignmentStatus'>

export const ASSIGNMENT_STATUS_LABEL: Record<AssignmentStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  submitted: 'Submitted',
  graded: 'Graded',
}

export type ModuleRead = Schema<'ModuleRead'>

export type AssignmentProgress = Schema<'AssignmentProgress'>

export type CompletionProgress = Schema<'CompletionProgress'>

export type ModuleSummary = Schema<'ModuleSummary'>

export type AttachmentKind = Schema<'AttachmentKind'>

export type Attachment = Schema<'AttachmentRead'>

export type AttachmentExtractedText = Schema<'AttachmentExtractedText'>

export type Todo = Schema<'TodoRead'>

export type Assignment = Schema<'AssignmentRead'>

export type CalendarEvent = Schema<'CalendarEvent'>

/** A weekly busy-time rule; expanded into occurrences on read, not stored per occurrence. */
export type PersonalEvent = Schema<'PersonalEventRead'>

export type PersonalEventInput = Schema<'PersonalEventCreate'>

/**
 * A subscribed ICS calendar: a Google Calendar secret address, or an uploaded timetable file. Series
 * linked to a module become its lectures; every other event counts as busy time.
 */
export type CalendarFeed = Schema<'CalendarFeedRead'>

export type CalendarFeedInput = Schema<'CalendarFeedCreate'>

/** One event series in a feed: every timed event with this exact title. */
export type FeedSeries = Schema<'FeedSeriesRead'>

/** A series from any feed (`GET /calendar-feeds/series`). */
export type CalendarSeries = Schema<'CalendarSeriesRead'>

export type RevisionPlanInput = Schema<'RevisionPlanCreate'>

/** A planned block of revision for an exam. */
export type RevisionSession = Schema<'RevisionSessionRead'>

/** Whether an exam's revision plan has drifted since it was last made or replanned. */
export type RevisionPlanStatus = Schema<'RevisionPlanStatus'>

export type RevisionSessionDetail = Schema<'RevisionSessionDetail'>

export type QuickTodo = Schema<'QuickTodoRead'>

export type QuickNote = Schema<'QuickNoteRead'>

export type Lecture = Schema<'LectureRead'>

export type Submodule = Schema<'SubmoduleRead'>

/** A single Submodule as its own endpoints return it: with its AI summary. */
export type SubmoduleDetail = Schema<'SubmoduleDetail'>

export type SubmoduleIndexEntry = Schema<'SubmoduleIndexEntry'>

/** A topic for the Weakest topics widget, with the revision planner's weakness score. */
export type WeakTopic = Schema<'WeakTopic'>

/** `ai` = generated and accepted in the review dialog. */
export type FlashcardSource = Schema<'FlashcardSource'>

export type Flashcard = Schema<'FlashcardRead'>

/** A due card, plus the interval in days each rating would give it next, keyed by SM-2 quality. */
export type FlashcardDue = Schema<'FlashcardDue'>

export type FlashcardReview = Schema<'FlashcardReviewRead'>

/** Read `dashboard_layout` through `lib/dashboardLayout.ts::normalizeLayout` and `banner` through `lib/moduleBanner.ts::normalizeBanner`. */
export type ModuleDetail = Schema<'ModuleDetail'>

/** `stats` are stat ids, in order; see `lib/moduleBanner.ts`. */
export type ModuleBannerConfig = Schema<'ModuleBanner-Output'>

export type ModuleCreateInput = Schema<'ModuleCreate'>

export type ModuleUpdateInput = Schema<'ModuleUpdate'>

export type AssignmentCreateInput = Schema<'AssignmentCreate'>

export type AssignmentUpdateInput = Schema<'AssignmentUpdate'>

export type SubmoduleCreateInput = Schema<'SubmoduleCreate'>

export type SubmoduleUpdateInput = Schema<'SubmoduleUpdate'>

export type FlashcardCreateInput = Schema<'FlashcardCreate'>

/** One extractable Attachment in a Submodule's AI source material. */
export type SourceAttachment = Schema<'SourceAttachmentRead'>

/** What an AI feature would send for a Submodule (note + Attachment text) and its rough size. */
export type SubmoduleSourceEstimate = Schema<'SubmoduleSourceEstimate'>

export type FlashcardProposal = Schema<'FlashcardProposal'>

export type LectureCreateInput = Schema<'LectureCreate'>

/** A feed lecture accepts only `submodule_ids`. */
export type LectureUpdateInput = Schema<'LectureUpdate'>

/**
 * Formats a Date's local wall-clock components as a naive datetime string
 * ("YYYY-MM-DDTHH:MM:SS", no timezone). The backend stores/returns naive timestamps and
 * the app reads them back with `new Date(iso)`, which treats a string with no timezone
 * suffix as local time - so writes must never go through `.toISOString()` (UTC). Doing so
 * shifts the stored value by the browser's UTC offset, and since that offset moves with
 * DST, the shift isn't even constant across a series of dates.
 */
export function toNaiveDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/**
 * A non-2xx API response. `message` is the backend's `detail` when it sent a string one. `kind`
 * is set on AI failures (see `lib/ai.ts`), whose `detail` is already a readable message.
 */
export class ApiError extends Error {
  readonly status: number
  readonly kind: string | null

  constructor(message: string, status: number, kind: string | null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.kind = kind
  }
}

/** True when the backend answered 404. Any other failure (network error, 5xx) means it's down. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

/**
 * Typed against the backend's paths (`api.gen.ts`): a wrong path, param or body fails to compile, and
 * each response's type comes from its route. Call through `unwrap`.
 */
let keepalive = false

/**
 * While on, requests are sent with `keepalive`, so they finish even if the page is unloading
 * (`lib/saveOnExit.ts` turns it on while flushing unsaved notes).
 */
export function setKeepalive(on: boolean): void {
  keepalive = on
}

const api = createClient<paths>({
  // Absolute, as openapi-fetch builds a `Request`, which outside a browser (tests) rejects a relative URL.
  baseUrl: new URL(API_BASE, globalThis.location?.origin ?? 'http://localhost').href,
  // Looked up on each call, not captured when the client is made, so tests can stub `fetch`. A keepalive
  // request is refused for bodies over 64 KB; then it goes as a plain one.
  fetch: (request) =>
    keepalive
      ? globalThis.fetch(request.clone(), { keepalive: true }).catch(() => globalThis.fetch(request))
      : globalThis.fetch(request),
})

/**
 * An openapi-fetch result's data, or an `ApiError` carrying the backend's `detail` and `kind`. A
 * network failure rejects with fetch's own `TypeError` (see `lib/ai.ts`).
 */
async function unwrap<T>(pending: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let result: Awaited<typeof pending>
  try {
    result = await pending
  } catch (networkError) {
    recordError(`Network error: ${networkError instanceof Error ? networkError.message : String(networkError)}`)
    throw networkError
  }
  const { data, error, response } = result
  if (!response.ok) {
    const body = (typeof error === 'object' ? error : null) as { detail?: unknown; kind?: unknown } | null
    const detail = typeof body?.detail === 'string' ? body.detail : null
    const kind = typeof body?.kind === 'string' ? body.kind : null
    const message = detail ?? `${response.status} ${response.statusText}`
    // Server failures go to "Report a problem" (path only: a query can hold search text).
    if (response.status >= 500) recordError(`${response.status} from ${pathOf(response.url)}: ${message}`)
    throw new ApiError(message, response.status, kind)
  }
  return data as T
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname
  } catch {
    return 'the server'
  }
}

/** For multipart routes: sends the body's fields (files included) as `FormData`. */
function asFormData(body: Record<string, string | Blob>): FormData {
  const form = new FormData()
  for (const [name, value] of Object.entries(body)) form.append(name, value)
  return form
}

export function listModules() {
  return unwrap(api.GET('/modules'))
}

/** What `refreshModuleLectures` did. */
export type ModuleLecturesRefreshed = Schema<'ModuleLecturesRefreshed'>

/** Fetches every calendar now and links series named with the module's code. */
export function refreshModuleLectures(id: number) {
  return unwrap(api.POST('/modules/{module_id}/refresh-lectures', { params: { path: { module_id: id } } }))
}

export function getModule(id: number) {
  return unwrap(api.GET('/modules/{module_id}', { params: { path: { module_id: id } } }))
}

export function createModule(input: ModuleCreateInput) {
  return unwrap(api.POST('/modules', { body: input }))
}

export function updateModule(id: number, input: ModuleUpdateInput) {
  return unwrap(api.PATCH('/modules/{module_id}', { params: { path: { module_id: id } }, body: input }))
}

/** What a delete returns: the token that undoes it, for a couple of minutes (see `lib/undoToast.ts`). */
export type DeleteResult = Schema<'DeleteResult'>

/** Puts back everything one delete removed. 404 once it's expired or used; 409 if it no longer fits. */
export function undoDelete(token: string): Promise<void> {
  return unwrap(api.POST('/undo/{token}', { params: { path: { token: token } } }))
}

export function deleteModule(id: number) {
  return unwrap(api.DELETE('/modules/{module_id}', { params: { path: { module_id: id } } }))
}

/** A year of study (#101). Every module belongs to one. */
export type Year = Schema<'YearRead'>

export type YearInput = Schema<'YearUpdate'>

/** Every year, in order. */
export function listYears() {
  return unwrap(api.GET('/years'))
}

export function createYear(input: Schema<'YearCreate'>) {
  return unwrap(api.POST('/years', { body: input }))
}

export function updateYear(id: number, input: YearInput) {
  return unwrap(api.PATCH('/years/{year_id}', { params: { path: { year_id: id } }, body: input }))
}

/** `ids` is every year's id in the new order. */
export function reorderYears(ids: number[]) {
  return unwrap(api.PUT('/years/order', { body: { ids } }))
}

/** 409 while the year holds modules, or when it's the last one. */
export function deleteYear(id: number) {
  return unwrap(api.DELETE('/years/{year_id}', { params: { path: { year_id: id } } }))
}

/** Every assignment in every module. */
export function listAssignments() {
  return unwrap(api.GET('/assignments'))
}

/** Unfinished assignments, soonest first; `yearId` keeps one year's modules' (#101). */
export function listUpcomingAssignments(limit = 5, yearId?: number | null) {
  return unwrap(api.GET('/assignments', { params: { query: { upcoming: true, limit, year_id: yearId } } }))
}

export function getAssignment(id: number) {
  return unwrap(api.GET('/assignments/{assignment_id}', { params: { path: { assignment_id: id } } }))
}

export function createAssignment(input: AssignmentCreateInput) {
  return unwrap(api.POST('/assignments', { body: input }))
}

export function updateAssignment(id: number, input: AssignmentUpdateInput) {
  return unwrap(api.PATCH('/assignments/{assignment_id}', { params: { path: { assignment_id: id } }, body: input }))
}

export function deleteAssignment(id: number) {
  return unwrap(api.DELETE('/assignments/{assignment_id}', { params: { path: { assignment_id: id } } }))
}

export function uploadAssignmentAttachment(assignmentId: number, file: File) {
  return unwrap(
    api.POST('/assignments/{assignment_id}/attachments', {
      params: { path: { assignment_id: assignmentId } },
      body: { file },
      bodySerializer: asFormData,
    }),
  )
}

export function createTodo(assignmentId: number, text: string) {
  return unwrap(api.POST('/assignments/{assignment_id}/todos', { params: { path: { assignment_id: assignmentId } }, body: { text } }))
}

export function updateTodo(assignmentId: number, todoId: number, input: Schema<'TodoUpdate'>) {
  return unwrap(
    api.PATCH('/assignments/{assignment_id}/todos/{todo_id}', {
      params: { path: { assignment_id: assignmentId, todo_id: todoId } },
      body: input,
    }),
  )
}

export function deleteTodo(assignmentId: number, todoId: number): Promise<void> {
  return unwrap(
    api.DELETE('/assignments/{assignment_id}/todos/{todo_id}', {
      params: { path: { assignment_id: assignmentId, todo_id: todoId } },
    }),
  )
}

export function getAttachmentExtractedText(id: number) {
  return unwrap(api.GET('/attachments/{attachment_id}/extracted-text', { params: { path: { attachment_id: id } } }))
}

export function deleteAttachment(id: number) {
  return unwrap(api.DELETE('/attachments/{attachment_id}', { params: { path: { attachment_id: id } } }))
}

export function getSubmodule(id: number) {
  return unwrap(api.GET('/submodules/{submodule_id}', { params: { path: { submodule_id: id } } }))
}

export function createSubmodule(input: SubmoduleCreateInput) {
  return unwrap(api.POST('/submodules', { body: input }))
}

export function updateSubmodule(id: number, input: SubmoduleUpdateInput) {
  return unwrap(api.PATCH('/submodules/{submodule_id}', { params: { path: { submodule_id: id } }, body: input }))
}

export function deleteSubmodule(id: number) {
  return unwrap(api.DELETE('/submodules/{submodule_id}', { params: { path: { submodule_id: id } } }))
}

export function listSubmodulesIndex(search?: string) {
  return unwrap(api.GET('/submodules', { params: { query: { search: search || undefined } } }))
}

/** Topics with cards, weakest first (`GET /submodules/weakest`). */
export function listWeakestTopics(filter: { limit?: number; moduleId?: number; submoduleIds?: number[] } = {}) {
  return unwrap(
    api.GET('/submodules/weakest', {
      params: {
        query: { limit: filter.limit || undefined, module_id: filter.moduleId, submodule_ids: filter.submoduleIds },
      },
    }),
  )
}

export function resolveWikilink(title: string, moduleId: number) {
  return unwrap(api.GET('/submodules/resolve', { params: { query: { title, module_id: moduleId } } }))
}

export function uploadSubmoduleAttachment(submoduleId: number, file: File) {
  return unwrap(
    api.POST('/submodules/{submodule_id}/attachments', {
      params: { path: { submodule_id: submoduleId } },
      body: { file },
      bodySerializer: asFormData,
    }),
  )
}

export function listFlashcards(filter: { moduleId?: number; submoduleId?: number }) {
  return unwrap(
    api.GET('/flashcards', { params: { query: { module_id: filter.moduleId, submodule_id: filter.submoduleId } } }),
  )
}

/** `noTopic`: only cards on no Submodule (combine with `moduleId`). */
export function listDueFlashcards(scope: {
  moduleId?: number
  submoduleId?: number
  submoduleIds?: number[]
  noTopic?: boolean
}) {
  return unwrap(
    api.GET('/flashcards/due', {
      params: {
        query: {
          module_id: scope.moduleId,
          submodule_id: scope.submoduleId,
          submodule_ids: scope.submoduleIds,
          no_submodule: scope.noTopic || undefined,
        },
      },
    }),
  )
}

/** `quality` is SM-2's 0–5 recall rating; >=3 counts as correct. */
export function reviewFlashcard(id: number, quality: number) {
  return unwrap(api.POST('/flashcards/{flashcard_id}/review', { params: { path: { flashcard_id: id } }, body: { quality } }))
}

export function createFlashcard(input: FlashcardCreateInput) {
  return unwrap(api.POST('/flashcards', { body: input }))
}

/**
 * Estimates a Submodule's AI source material. Converts its Attachments on first use, so it can
 * take a few seconds. `rawPdfIds` are near-empty PDFs to send as the original file instead.
 */
export function getSubmoduleAISource(submoduleId: number, rawPdfIds: number[] = []) {
  return unwrap(
    api.GET('/submodules/{submodule_id}/ai-source', {
      params: { path: { submodule_id: submoduleId }, query: { raw_pdf_ids: rawPdfIds } },
    }),
  )
}

/** Proposals only; nothing is saved. Accepted cards go through `createFlashcard` with `source: 'ai'`. */
export function generateFlashcards(submoduleId: number, input: Schema<'FlashcardGenerateRequest'>) {
  return unwrap(
    api.POST('/submodules/{submodule_id}/flashcards/generate', { params: { path: { submodule_id: submoduleId } }, body: input }),
  )
}

/** Generates (or regenerates) and stores the Submodule's summary; returns the updated Submodule. */
export function summarizeSubmodule(submoduleId: number, input: Schema<'SubmoduleSummaryRequest'>) {
  return unwrap(api.POST('/submodules/{submodule_id}/summary', { params: { path: { submodule_id: submoduleId } }, body: input }))
}

/** The card's latest reviews (up to 20), newest first. */
export function listFlashcardReviews(id: number) {
  return unwrap(api.GET('/flashcards/{flashcard_id}/reviews', { params: { path: { flashcard_id: id } } }))
}

/** Edits text or moves the card (`submodule_id: null` = the whole Module); scheduling is kept. */
export function updateFlashcard(id: number, input: Schema<'FlashcardUpdate'>) {
  return unwrap(api.PATCH('/flashcards/{flashcard_id}', { params: { path: { flashcard_id: id } }, body: input }))
}

export function deleteFlashcard(id: number) {
  return unwrap(api.DELETE('/flashcards/{flashcard_id}', { params: { path: { flashcard_id: id } } }))
}

export function listLectures(moduleId: number) {
  return unwrap(api.GET('/lectures', { params: { query: { module_id: moduleId } } }))
}

export function createLecture(input: LectureCreateInput) {
  return unwrap(api.POST('/lectures', { body: input }))
}

export function updateLecture(id: number, input: LectureUpdateInput) {
  return unwrap(api.PATCH('/lectures/{lecture_id}', { params: { path: { lecture_id: id } }, body: input }))
}

/** Gives every listed lecture (one module's) exactly these Submodules, replacing what each had. */
export function setLecturesSubmodules(lectureIds: number[], submoduleIds: number[]) {
  return unwrap(api.PUT('/lectures/submodules', { body: { lecture_ids: lectureIds, submodule_ids: submoduleIds } }))
}

/** Deletes several lectures (e.g. a series) at once: all or none, with one undo. */
export function deleteLectures(ids: number[]) {
  return unwrap(api.DELETE('/lectures', { params: { query: { ids } } }))
}

/** Flashcard reviews per local day ("YYYY-MM-DD" → count; days with none are left out). */
export function getActivity(filter: { start: string; end: string; moduleId?: number }) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  return unwrap(
    api.GET('/stats/activity', {
      params: { query: { start: filter.start, end: filter.end, tz, module_id: filter.moduleId } },
    }),
  )
}

export function getCalendar(start: Date, end: Date) {
  return unwrap(api.GET('/calendar', { params: { query: { start: toNaiveDateTime(start), end: toNaiveDateTime(end) } } }))
}

/** Rejects with an `ApiError` whose message explains when there isn't enough time. */
export function createRevisionPlan(assignmentId: number, input: RevisionPlanInput) {
  return unwrap(
    api.POST('/assignments/{assignment_id}/revision-plan', { params: { path: { assignment_id: assignmentId } }, body: input }),
  )
}

/**
 * Keeps sessions that are done or already started and reschedules the rest; resolves to the whole plan.
 * Rejects like `createRevisionPlan`, leaving the plan unchanged.
 */
export function replanRevision(assignmentId: number, input: RevisionPlanInput) {
  return unwrap(
    api.POST('/assignments/{assignment_id}/revision-plan/replan', { params: { path: { assignment_id: assignmentId } }, body: input }),
  )
}

export function getRevisionPlanStatus(assignmentId: number) {
  return unwrap(api.GET('/assignments/{assignment_id}/revision-plan/status', { params: { path: { assignment_id: assignmentId } } }))
}

export function deleteRevisionPlan(assignmentId: number): Promise<void> {
  return unwrap(api.DELETE('/assignments/{assignment_id}/revision-plan', { params: { path: { assignment_id: assignmentId } } }))
}

export function listRevisionSessions(filter: { assignmentId?: number; moduleId?: number; start?: Date; end?: Date }) {
  return unwrap(
    api.GET('/revision-sessions', {
      params: {
        query: {
          assignment_id: filter.assignmentId,
          module_id: filter.moduleId,
          start: filter.start && toNaiveDateTime(filter.start),
          end: filter.end && toNaiveDateTime(filter.end),
        },
      },
    }),
  )
}

export function getRevisionSession(id: number) {
  return unwrap(api.GET('/revision-sessions/{session_id}', { params: { path: { session_id: id } } }))
}

export function updateRevisionSession(id: number, input: Schema<'RevisionSessionUpdate'>) {
  return unwrap(api.PATCH('/revision-sessions/{session_id}', { params: { path: { session_id: id } }, body: input }))
}

export function listPersonalEvents() {
  return unwrap(api.GET('/personal-events'))
}

export function createPersonalEvent(input: PersonalEventInput) {
  return unwrap(api.POST('/personal-events', { body: input }))
}

export function updatePersonalEvent(id: number, input: Schema<'PersonalEventUpdate'>) {
  return unwrap(api.PATCH('/personal-events/{event_id}', { params: { path: { event_id: id } }, body: input }))
}

export function deletePersonalEvent(id: number): Promise<void> {
  return unwrap(api.DELETE('/personal-events/{event_id}', { params: { path: { event_id: id } } }))
}

export function listCalendarFeeds() {
  return unwrap(api.GET('/calendar-feeds'))
}

/** Saves the feed and syncs it straight away; a failed first sync still saves it, with `last_error` set. */
export function createCalendarFeed(input: CalendarFeedInput) {
  return unwrap(api.POST('/calendar-feeds', { body: input }))
}

export function updateCalendarFeed(id: number, input: Schema<'CalendarFeedUpdate'>) {
  return unwrap(api.PATCH('/calendar-feeds/{feed_id}', { params: { path: { feed_id: id } }, body: input }))
}

export function deleteCalendarFeed(id: number): Promise<void> {
  return unwrap(api.DELETE('/calendar-feeds/{feed_id}', { params: { path: { feed_id: id } } }))
}

/** Syncs the feed now. A failure still resolves, with `last_error` set and the cached events kept. */
export function refreshCalendarFeed(id: number) {
  return unwrap(api.POST('/calendar-feeds/{feed_id}/refresh', { params: { path: { feed_id: id } } }))
}

/** Creates a feed from an uploaded .ics file, e.g. a downloaded university timetable. */
export function uploadCalendarFeed(input: { name: string; color: string; file: File }) {
  return unwrap(api.POST('/calendar-feeds/upload', { body: input, bodySerializer: asFormData }))
}

/** Replaces an uploaded feed's file; linked lectures are updated in place. */
export function replaceCalendarFeedFile(id: number, file: File) {
  return unwrap(
    api.PUT('/calendar-feeds/{feed_id}/file', { params: { path: { feed_id: id } }, body: { file }, bodySerializer: asFormData }),
  )
}

export function listFeedSeries(id: number) {
  return unwrap(api.GET('/calendar-feeds/{feed_id}/series', { params: { path: { feed_id: id } } }))
}

/** Every feed's series, feeds by name. */
export function listAllFeedSeries() {
  return unwrap(api.GET('/calendar-feeds/series'))
}

/** Links one series to a module (`null` unlinks it), keeping the feed's other links. */
export function linkFeedSeries(feedId: number, title: string, moduleId: number | null) {
  return unwrap(
    api.POST('/calendar-feeds/{feed_id}/link', { params: { path: { feed_id: feedId } }, body: { title, module_id: moduleId } }),
  )
}

/** Replaces the feed's series → module links; titles not listed are unlinked (back to busy time). */
export function setFeedLinks(id: number, links: Schema<'FeedLinkItem'>[]) {
  return unwrap(api.PUT('/calendar-feeds/{feed_id}/links', { params: { path: { feed_id: id } }, body: links }))
}

/** Syncs every enabled feed not synced in the last hour; `refreshed` counts the successes. */
export function refreshStaleCalendarFeeds() {
  return unwrap(api.POST('/calendar-feeds/refresh-stale'))
}

export type ThemeMode = AppSettings['theme_mode']
export type Skin = AppSettings['skin']
export type TableAlignment = AppSettings['table_alignment']

/**
 * One dashboard widget (Overview or module page) on the 12-column grid. Read it through
 * `lib/dashboardLayout.ts::normalizeLayout`. Uses the request schema: the response one is untyped (the
 * backend's serializer returns a plain dict), and it only drops a null `type`/`config`, which are optional here.
 */
export type DashboardLayoutItem = Schema<'DashboardLayoutItem-Input'>

export type AppSettings = Schema<'AppSettingsRead'>

export type AppSettingsUpdate = Schema<'AppSettingsUpdate'>

export function getAppSettings() {
  return unwrap(api.GET('/settings'))
}

export function updateAppSettings(input: AppSettingsUpdate) {
  return unwrap(api.PATCH('/settings', { body: input }))
}

export type AIProvider = AIModelOption['provider']

export type AIModelOption = Schema<'AIModelRead'>

export function listAIModels() {
  return unwrap(api.GET('/ai/models'))
}

/** Checks the saved key against the selected model. Rejects with an `ApiError` on failure. */
export function testAIConnection() {
  return unwrap(api.POST('/ai/test'))
}

/** Every to-do, or with `moduleId` only that module's. */
export function listQuickTodos(filter: { moduleId?: number } = {}) {
  return unwrap(api.GET('/quick-todos', { params: { query: { module_id: filter.moduleId } } }))
}

/** A General to-do, or one in `moduleId`'s list. */
export function createQuickTodo(text: string, moduleId: number | null = null) {
  return unwrap(api.POST('/quick-todos', { body: { text, module_id: moduleId } }))
}

export function updateQuickTodo(id: number, input: Schema<'QuickTodoUpdate'>) {
  return unwrap(api.PATCH('/quick-todos/{todo_id}', { params: { path: { todo_id: id } }, body: input }))
}

export function deleteQuickTodo(id: number): Promise<void> {
  return unwrap(api.DELETE('/quick-todos/{todo_id}', { params: { path: { todo_id: id } } }))
}

export function getQuickNote() {
  return unwrap(api.GET('/quick-note'))
}

export function updateQuickNote(content: string) {
  return unwrap(api.PATCH('/quick-note', { body: { content } }))
}

/** The folder holding the database, uploads and backups (absolute, on the server's disk). */
export function getDataLocation() {
  return unwrap(api.GET('/backup/location'))
}

/** `GET /backup`: a zip of every table and uploaded file, served as a download (link to it, don't fetch it). */
export const BACKUP_DOWNLOAD_URL = `${API_BASE}/backup`

export type RestoreResult = Schema<'RestoreResult'>

/** Replaces everything with the backup's data and files, after the server saves a copy of the current data. */
export function restoreBackup(file: File) {
  return unwrap(api.POST('/backup/restore', { body: { file }, bodySerializer: asFormData }))
}

export type SavedBackupKind = SavedBackup['kind']

/** A backup zip in the backup folder. */
export type SavedBackup = Schema<'SavedBackup'>

export type SavedBackups = Schema<'SavedBackups'>

/** The backups the server has saved itself (automatic, before a restore, before an update). */
export function getSavedBackups() {
  return unwrap(api.GET('/backup/saved'))
}

/** Like `restoreBackup`, from a backup already in the backup folder. */
export function restoreSavedBackup(name: string) {
  return unwrap(api.POST('/backup/saved/{name}/restore', { params: { path: { name: name } } }))
}

// --- Search (the command palette, #119) ---

/** A stretch of note text around a match, with the matched words' [start, end) offsets. */
export type SearchSnippet = Schema<'Snippet'>

export type SearchResults = Schema<'SearchResults'>

/** Modules, topics, assignments and cards with every word of `q` in their title or text. */
export function search(q: string, signal?: AbortSignal) {
  // openapi-fetch's response typing widens tuples to arrays (`highlights` would be `number[][]`); the JSON is the same.
  return unwrap(api.GET('/search', { params: { query: { q } }, signal })) as Promise<SearchResults>
}
