import type { components } from './api.gen'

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init)
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : null
    const kind = typeof body?.kind === 'string' ? body.kind : null
    throw new ApiError(detail ?? `${res.status} ${res.statusText}`, res.status, kind)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function patchJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function uploadFile<T>(path: string, file: File): Promise<T> {
  const formData = new FormData()
  formData.append('file', file)
  return request<T>(path, { method: 'POST', body: formData })
}

export function listModules() {
  return request<ModuleSummary[]>('/modules')
}

/** What `refreshModuleLectures` did. */
export type ModuleLecturesRefreshed = Schema<'ModuleLecturesRefreshed'>

/** Fetches every calendar now and links series named with the module's code. */
export function refreshModuleLectures(id: number) {
  return postJson<ModuleLecturesRefreshed>(`/modules/${id}/refresh-lectures`, {})
}

export function getModule(id: number) {
  return request<ModuleDetail>(`/modules/${id}`)
}

export function createModule(input: ModuleCreateInput) {
  return postJson<ModuleRead>('/modules', input)
}

export function updateModule(id: number, input: ModuleUpdateInput) {
  return patchJson<ModuleRead>(`/modules/${id}`, input)
}

/** What a delete returns: the token that undoes it, for a couple of minutes (see `lib/undoToast.ts`). */
export type DeleteResult = Schema<'DeleteResult'>

/** Puts back everything one delete removed. 404 once it's expired or used; 409 if it no longer fits. */
export function undoDelete(token: string) {
  return request<void>(`/undo/${encodeURIComponent(token)}`, { method: 'POST' })
}

export function deleteModule(id: number) {
  return request<DeleteResult>(`/modules/${id}`, { method: 'DELETE' })
}

/** A year of study (#101). Every module belongs to one. */
export type Year = Schema<'YearRead'>

export type YearInput = Schema<'YearUpdate'>

/** Every year, in order. */
export function listYears() {
  return request<Year[]>('/years')
}

export function createYear(input: Schema<'YearCreate'>) {
  return postJson<Year>('/years', input)
}

export function updateYear(id: number, input: YearInput) {
  return patchJson<Year>(`/years/${id}`, input)
}

/** `ids` is every year's id in the new order. */
export function reorderYears(ids: number[]) {
  return request<Year[]>('/years/order', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  })
}

/** 409 while the year holds modules, or when it's the last one. */
export function deleteYear(id: number) {
  return request<DeleteResult>(`/years/${id}`, { method: 'DELETE' })
}

/** Every assignment in every module. */
export function listAssignments() {
  return request<Assignment[]>('/assignments')
}

/** Unfinished assignments, soonest first; `yearId` keeps one year's modules' (#101). */
export function listUpcomingAssignments(limit = 5, yearId?: number | null) {
  const year = yearId != null ? `&year_id=${yearId}` : ''
  return request<Assignment[]>(`/assignments?upcoming=true&limit=${limit}${year}`)
}

export function getAssignment(id: number) {
  return request<Assignment>(`/assignments/${id}`)
}

export function createAssignment(input: AssignmentCreateInput) {
  return postJson<Assignment>('/assignments', input)
}

export function updateAssignment(id: number, input: AssignmentUpdateInput) {
  return patchJson<Assignment>(`/assignments/${id}`, input)
}

export function deleteAssignment(id: number) {
  return request<DeleteResult>(`/assignments/${id}`, { method: 'DELETE' })
}

export function uploadAssignmentAttachment(assignmentId: number, file: File) {
  return uploadFile<Attachment>(`/assignments/${assignmentId}/attachments`, file)
}

export function createTodo(assignmentId: number, text: string) {
  return postJson<Todo>(`/assignments/${assignmentId}/todos`, { text })
}

export function updateTodo(assignmentId: number, todoId: number, input: Schema<'TodoUpdate'>) {
  return patchJson<Todo>(`/assignments/${assignmentId}/todos/${todoId}`, input)
}

export function deleteTodo(assignmentId: number, todoId: number) {
  return request<void>(`/assignments/${assignmentId}/todos/${todoId}`, { method: 'DELETE' })
}

export function getAttachmentExtractedText(id: number) {
  return request<AttachmentExtractedText>(`/attachments/${id}/extracted-text`)
}

export function deleteAttachment(id: number) {
  return request<DeleteResult>(`/attachments/${id}`, { method: 'DELETE' })
}

export function getSubmodule(id: number) {
  return request<SubmoduleDetail>(`/submodules/${id}`)
}

export function createSubmodule(input: SubmoduleCreateInput) {
  return postJson<SubmoduleDetail>('/submodules', input)
}

export function updateSubmodule(id: number, input: SubmoduleUpdateInput) {
  return patchJson<SubmoduleDetail>(`/submodules/${id}`, input)
}

export function deleteSubmodule(id: number) {
  return request<DeleteResult>(`/submodules/${id}`, { method: 'DELETE' })
}

export function listSubmodulesIndex(search?: string) {
  const params = new URLSearchParams()
  if (search) params.set('search', search)
  return request<SubmoduleIndexEntry[]>(`/submodules?${params}`)
}

/** Topics with cards, weakest first (`GET /submodules/weakest`). */
export function listWeakestTopics(filter: { limit?: number; moduleId?: number } = {}) {
  const params = new URLSearchParams()
  if (filter.limit) params.set('limit', String(filter.limit))
  if (filter.moduleId !== undefined) params.set('module_id', String(filter.moduleId))
  return request<WeakTopic[]>(`/submodules/weakest?${params}`)
}

export function resolveWikilink(title: string, moduleId: number) {
  const params = new URLSearchParams({ title, module_id: String(moduleId) })
  return request<Schema<'SubmoduleLinkTarget'>>(`/submodules/resolve?${params}`)
}

export function uploadSubmoduleAttachment(submoduleId: number, file: File) {
  return uploadFile<Attachment>(`/submodules/${submoduleId}/attachments`, file)
}

export function listFlashcards(filter: { moduleId?: number; submoduleId?: number }) {
  const params = new URLSearchParams()
  if (filter.moduleId !== undefined) params.set('module_id', String(filter.moduleId))
  if (filter.submoduleId !== undefined) params.set('submodule_id', String(filter.submoduleId))
  return request<Flashcard[]>(`/flashcards?${params}`)
}

/** `noTopic`: only cards on no Submodule (combine with `moduleId`). */
export function listDueFlashcards(scope: { moduleId?: number; submoduleId?: number; noTopic?: boolean }) {
  const params = new URLSearchParams()
  if (scope.moduleId !== undefined) params.set('module_id', String(scope.moduleId))
  if (scope.submoduleId !== undefined) params.set('submodule_id', String(scope.submoduleId))
  if (scope.noTopic) params.set('no_submodule', 'true')
  return request<FlashcardDue[]>(`/flashcards/due?${params}`)
}

/** `quality` is SM-2's 0–5 recall rating; >=3 counts as correct. */
export function reviewFlashcard(id: number, quality: number) {
  return postJson<Flashcard>(`/flashcards/${id}/review`, { quality })
}

export function createFlashcard(input: FlashcardCreateInput) {
  return postJson<Flashcard>('/flashcards', input)
}

/**
 * Estimates a Submodule's AI source material. Converts its Attachments on first use, so it can
 * take a few seconds. `rawPdfIds` are near-empty PDFs to send as the original file instead.
 */
export function getSubmoduleAISource(submoduleId: number, rawPdfIds: number[] = []) {
  const params = new URLSearchParams()
  for (const id of rawPdfIds) params.append('raw_pdf_ids', String(id))
  return request<SubmoduleSourceEstimate>(`/submodules/${submoduleId}/ai-source?${params}`)
}

/** Proposals only; nothing is saved. Accepted cards go through `createFlashcard` with `source: 'ai'`. */
export function generateFlashcards(submoduleId: number, input: Schema<'FlashcardGenerateRequest'>) {
  return postJson<Schema<'FlashcardProposals'>>(`/submodules/${submoduleId}/flashcards/generate`, input)
}

/** Generates (or regenerates) and stores the Submodule's summary; returns the updated Submodule. */
export function summarizeSubmodule(submoduleId: number, input: Schema<'SubmoduleSummaryRequest'>) {
  return postJson<SubmoduleDetail>(`/submodules/${submoduleId}/summary`, input)
}

/** The card's latest reviews (up to 20), newest first. */
export function listFlashcardReviews(id: number) {
  return request<FlashcardReview[]>(`/flashcards/${id}/reviews`)
}

/** Edits text or moves the card (`submodule_id: null` = the whole Module); scheduling is kept. */
export function updateFlashcard(id: number, input: Schema<'FlashcardUpdate'>) {
  return patchJson<Flashcard>(`/flashcards/${id}`, input)
}

export function deleteFlashcard(id: number) {
  return request<DeleteResult>(`/flashcards/${id}`, { method: 'DELETE' })
}

export function listLectures(moduleId: number) {
  return request<Lecture[]>(`/lectures?module_id=${moduleId}`)
}

export function createLecture(input: LectureCreateInput) {
  return postJson<Lecture>('/lectures', input)
}

export function updateLecture(id: number, input: LectureUpdateInput) {
  return patchJson<Lecture>(`/lectures/${id}`, input)
}

/** Gives every listed lecture (one module's) exactly these Submodules, replacing what each had. */
export function setLecturesSubmodules(lectureIds: number[], submoduleIds: number[]) {
  return request<Lecture[]>('/lectures/submodules', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lecture_ids: lectureIds, submodule_ids: submoduleIds }),
  })
}

/** Deletes several lectures (e.g. a series) at once: all or none, with one undo. */
export function deleteLectures(ids: number[]) {
  const query = new URLSearchParams(ids.map((id) => ['ids', String(id)]))
  return request<DeleteResult>(`/lectures?${query}`, { method: 'DELETE' })
}

/** Flashcard reviews per local day ("YYYY-MM-DD" → count; days with none are left out). */
export function getActivity(filter: { start: string; end: string; moduleId?: number }) {
  const params = new URLSearchParams({ start: filter.start, end: filter.end, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
  if (filter.moduleId !== undefined) params.set('module_id', String(filter.moduleId))
  return request<Record<string, number>>(`/stats/activity?${params}`)
}

export function getCalendar(start: Date, end: Date) {
  const params = new URLSearchParams({
    start: toNaiveDateTime(start),
    end: toNaiveDateTime(end),
  })
  return request<CalendarEvent[]>(`/calendar?${params}`)
}

/** Rejects with an `ApiError` whose message explains when there isn't enough time. */
export function createRevisionPlan(assignmentId: number, input: RevisionPlanInput) {
  return postJson<RevisionSession[]>(`/assignments/${assignmentId}/revision-plan`, input)
}

/**
 * Keeps sessions that are done or already started and reschedules the rest; resolves to the whole plan.
 * Rejects like `createRevisionPlan`, leaving the plan unchanged.
 */
export function replanRevision(assignmentId: number, input: RevisionPlanInput) {
  return postJson<RevisionSession[]>(`/assignments/${assignmentId}/revision-plan/replan`, input)
}

export function getRevisionPlanStatus(assignmentId: number) {
  return request<RevisionPlanStatus>(`/assignments/${assignmentId}/revision-plan/status`)
}

export function deleteRevisionPlan(assignmentId: number) {
  return request<void>(`/assignments/${assignmentId}/revision-plan`, { method: 'DELETE' })
}

export function listRevisionSessions(filter: { assignmentId?: number; moduleId?: number; start?: Date; end?: Date }) {
  const params = new URLSearchParams()
  if (filter.assignmentId !== undefined) params.set('assignment_id', String(filter.assignmentId))
  if (filter.moduleId !== undefined) params.set('module_id', String(filter.moduleId))
  if (filter.start) params.set('start', toNaiveDateTime(filter.start))
  if (filter.end) params.set('end', toNaiveDateTime(filter.end))
  return request<RevisionSession[]>(`/revision-sessions?${params}`)
}

export function getRevisionSession(id: number) {
  return request<RevisionSessionDetail>(`/revision-sessions/${id}`)
}

export function updateRevisionSession(id: number, input: Schema<'RevisionSessionUpdate'>) {
  return patchJson<RevisionSession>(`/revision-sessions/${id}`, input)
}

export function listPersonalEvents() {
  return request<PersonalEvent[]>('/personal-events')
}

export function createPersonalEvent(input: PersonalEventInput) {
  return postJson<PersonalEvent>('/personal-events', input)
}

export function updatePersonalEvent(id: number, input: Schema<'PersonalEventUpdate'>) {
  return patchJson<PersonalEvent>(`/personal-events/${id}`, input)
}

export function deletePersonalEvent(id: number) {
  return request<void>(`/personal-events/${id}`, { method: 'DELETE' })
}

export function listCalendarFeeds() {
  return request<CalendarFeed[]>('/calendar-feeds')
}

/** Saves the feed and syncs it straight away; a failed first sync still saves it, with `last_error` set. */
export function createCalendarFeed(input: CalendarFeedInput) {
  return postJson<CalendarFeed>('/calendar-feeds', input)
}

export function updateCalendarFeed(id: number, input: Schema<'CalendarFeedUpdate'>) {
  return patchJson<CalendarFeed>(`/calendar-feeds/${id}`, input)
}

export function deleteCalendarFeed(id: number) {
  return request<void>(`/calendar-feeds/${id}`, { method: 'DELETE' })
}

/** Syncs the feed now. A failure still resolves, with `last_error` set and the cached events kept. */
export function refreshCalendarFeed(id: number) {
  return postJson<CalendarFeed>(`/calendar-feeds/${id}/refresh`, {})
}

/** Creates a feed from an uploaded .ics file, e.g. a downloaded university timetable. */
export function uploadCalendarFeed(input: { name: string; color: string; file: File }) {
  const formData = new FormData()
  formData.append('name', input.name)
  formData.append('color', input.color)
  formData.append('file', input.file)
  return request<CalendarFeed>('/calendar-feeds/upload', { method: 'POST', body: formData })
}

/** Replaces an uploaded feed's file; linked lectures are updated in place. */
export function replaceCalendarFeedFile(id: number, file: File) {
  const formData = new FormData()
  formData.append('file', file)
  return request<CalendarFeed>(`/calendar-feeds/${id}/file`, { method: 'PUT', body: formData })
}

export function listFeedSeries(id: number) {
  return request<FeedSeries[]>(`/calendar-feeds/${id}/series`)
}

/** Every feed's series, feeds by name. */
export function listAllFeedSeries() {
  return request<CalendarSeries[]>('/calendar-feeds/series')
}

/** Links one series to a module (`null` unlinks it), keeping the feed's other links. */
export function linkFeedSeries(feedId: number, title: string, moduleId: number | null) {
  return postJson<CalendarFeed>(`/calendar-feeds/${feedId}/link`, { title, module_id: moduleId })
}

/** Replaces the feed's series → module links; titles not listed are unlinked (back to busy time). */
export function setFeedLinks(id: number, links: Schema<'FeedLinkItem'>[]) {
  return request<CalendarFeed>(`/calendar-feeds/${id}/links`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(links),
  })
}

/** Syncs every enabled feed not synced in the last hour; `refreshed` counts the successes. */
export function refreshStaleCalendarFeeds() {
  return postJson<Schema<'CalendarFeedsRefreshed'>>('/calendar-feeds/refresh-stale', {})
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
  return request<AppSettings>('/settings')
}

export function updateAppSettings(input: AppSettingsUpdate) {
  return patchJson<AppSettings>('/settings', input)
}

export type AIProvider = AIModelOption['provider']

export type AIModelOption = Schema<'AIModelRead'>

export function listAIModels() {
  return request<AIModelOption[]>('/ai/models')
}

/** Checks the saved key against the selected model. Rejects with an `ApiError` on failure. */
export function testAIConnection() {
  return request<Schema<'AIConnectionResult'>>('/ai/test', { method: 'POST' })
}

/** Every to-do, or with `moduleId` only that module's. */
export function listQuickTodos(filter: { moduleId?: number } = {}) {
  const params = new URLSearchParams()
  if (filter.moduleId !== undefined) params.set('module_id', String(filter.moduleId))
  return request<QuickTodo[]>(`/quick-todos?${params}`)
}

/** A General to-do, or one in `moduleId`'s list. */
export function createQuickTodo(text: string, moduleId: number | null = null) {
  return postJson<QuickTodo>('/quick-todos', { text, module_id: moduleId })
}

export function updateQuickTodo(id: number, input: Schema<'QuickTodoUpdate'>) {
  return patchJson<QuickTodo>(`/quick-todos/${id}`, input)
}

export function deleteQuickTodo(id: number) {
  return request<void>(`/quick-todos/${id}`, { method: 'DELETE' })
}

export function getQuickNote() {
  return request<QuickNote>('/quick-note')
}

export function updateQuickNote(content: string) {
  return patchJson<QuickNote>('/quick-note', { content })
}

/** The folder holding the database, uploads and backups (absolute, on the server's disk). */
export function getDataLocation() {
  return request<Schema<'DataLocation'>>('/backup/location')
}

/** `GET /backup`: a zip of every table and uploaded file, served as a download (link to it, don't fetch it). */
export const BACKUP_DOWNLOAD_URL = `${API_BASE}/backup`

export type RestoreResult = Schema<'RestoreResult'>

/** Replaces everything with the backup's data and files, after the server saves a copy of the current data. */
export function restoreBackup(file: File) {
  return uploadFile<RestoreResult>('/backup/restore', file)
}

export type SavedBackupKind = SavedBackup['kind']

/** A backup zip in the backup folder. */
export type SavedBackup = Schema<'SavedBackup'>

export type SavedBackups = Schema<'SavedBackups'>

/** The backups the server has saved itself (automatic, before a restore, before an update). */
export function getSavedBackups() {
  return request<SavedBackups>('/backup/saved')
}

/** Like `restoreBackup`, from a backup already in the backup folder. */
export function restoreSavedBackup(name: string) {
  return request<RestoreResult>(`/backup/saved/${encodeURIComponent(name)}/restore`, { method: 'POST' })
}

// --- Search (the command palette, #119) ---

/** A stretch of note text around a match, with the matched words' [start, end) offsets. */
export type SearchSnippet = Schema<'Snippet'>

export type SearchResults = Schema<'SearchResults'>

/** Modules, topics, assignments and cards with every word of `q` in their title or text. */
export function search(q: string, signal?: AbortSignal) {
  return request<SearchResults>(`/search?${new URLSearchParams({ q })}`, { signal })
}
