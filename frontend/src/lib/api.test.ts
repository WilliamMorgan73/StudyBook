import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ApiError,
  deleteLectures,
  deleteTodo,
  getSubmoduleAISource,
  listFlashcards,
  listUpcomingAssignments,
  restoreSavedBackup,
  testAIConnection,
  undoDelete,
  updateModule,
  uploadCalendarFeed,
} from './api'

const fetchMock = vi.fn<(request: Request) => Promise<Response>>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function json(body: unknown, status = 200, statusText = 'OK') {
  return new Response(JSON.stringify(body), { status, statusText, headers: { 'Content-Type': 'application/json' } })
}

/** The one request the call sent. */
function sent(): Request {
  expect(fetchMock).toHaveBeenCalledTimes(1)
  return fetchMock.mock.calls[0][0]
}

/** Path and query of the request, without the origin. */
function target(request: Request) {
  const url = new URL(request.url)
  return `${url.pathname}${url.search}`
}

describe('api client', () => {
  it('sends JSON bodies to the path under /api and resolves to the response', async () => {
    fetchMock.mockResolvedValue(json({ id: 3, name: 'Networks' }))

    await expect(updateModule(3, { name: 'Networks' })).resolves.toEqual({ id: 3, name: 'Networks' })

    const request = sent()
    expect(request.method).toBe('PATCH')
    expect(target(request)).toBe('/api/modules/3')
    expect(request.headers.get('Content-Type')).toBe('application/json')
    expect(await request.json()).toEqual({ name: 'Networks' })
  })

  it("throws an ApiError with the backend's detail, status and kind", async () => {
    fetchMock.mockResolvedValue(json({ detail: 'Anthropic rejected the API key.', kind: 'auth' }, 502, 'Bad Gateway'))

    const error = await testAIConnection().catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ message: 'Anthropic rejected the API key.', status: 502, kind: 'auth' })
  })

  it('falls back to the status line when the error has no string detail', async () => {
    fetchMock.mockResolvedValue(json({ detail: [{ msg: 'field required' }] }, 422, 'Unprocessable Entity'))
    await expect(testAIConnection()).rejects.toMatchObject({ message: '422 Unprocessable Entity', kind: null })

    fetchMock.mockResolvedValue(new Response('Internal Server Error', { status: 500, statusText: 'Internal Server Error' }))
    await expect(testAIConnection()).rejects.toMatchObject({ message: '500 Internal Server Error', status: 500 })
  })

  it("rejects with fetch's own error when the backend is unreachable", async () => {
    const offline = new TypeError('Failed to fetch')
    fetchMock.mockRejectedValue(offline)

    await expect(testAIConnection()).rejects.toBe(offline)
  })

  it('resolves to undefined on 204 No Content', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(deleteTodo(1, 2)).resolves.toBeUndefined()
    expect(sent().method).toBe('DELETE')
  })

  it('repeats a key for each item of an array query param', async () => {
    fetchMock.mockResolvedValue(json({ undo_token: 'abc' }))

    await deleteLectures([4, 5, 6])

    expect(target(sent())).toBe('/api/lectures?ids=4&ids=5&ids=6')
  })

  it('leaves out query params that are undefined, null or empty', async () => {
    fetchMock.mockImplementation(async () => json([]))
    await listUpcomingAssignments(5, null)
    expect(target(sent())).toBe('/api/assignments?upcoming=true&limit=5')

    fetchMock.mockClear()
    await listFlashcards({})
    expect(target(sent())).toBe('/api/flashcards')

    fetchMock.mockClear()
    await getSubmoduleAISource(7)
    expect(target(sent())).toBe('/api/submodules/7/ai-source')
  })

  it('encodes path params', async () => {
    fetchMock.mockResolvedValue(json({}))
    await restoreSavedBackup('pre-restore 2026/12/01.zip')
    expect(target(sent())).toBe('/api/backup/saved/pre-restore%202026%2F12%2F01.zip/restore')

    fetchMock.mockClear()
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    await undoDelete('a/b?c')
    expect(target(sent())).toBe('/api/undo/a%2Fb%3Fc')
  })

  it('sends uploads as multipart form data, not JSON', async () => {
    fetchMock.mockResolvedValue(json({ id: 1 }))
    const file = new File(['BEGIN:VCALENDAR'], 'timetable.ics', { type: 'text/calendar' })

    await uploadCalendarFeed({ name: 'Uni', color: '#0ea5e9', file })

    const request = sent()
    expect(request.method).toBe('POST')
    expect(request.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=/)
    const form = await request.formData()
    expect(form.get('name')).toBe('Uni')
    expect(form.get('color')).toBe('#0ea5e9')
    expect((form.get('file') as File).name).toBe('timetable.ics')
  })
})
