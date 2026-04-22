import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  ApiError,
  apiGetState,
  apiPutState,
  apiCreateTask,
  apiPatchTask,
  apiDeleteTask,
  apiReorderTask,
  apiCreateStatus,
  apiUpdateStatus,
  apiDeleteStatus,
  apiReorderStatuses,
  apiReorderColumns,
  apiMoveTaskToColumn,
  apiReorderTasksInColumn,
  apiSyncColumns,
  apiPatchSettings,
} from '../api'
import type { Task, BoardColumn, StatusDefinition } from '../../types'

interface FetchCall {
  url: string
  init: RequestInit
}

let calls: FetchCall[] = []
let respond: (call: FetchCall) => Response | Promise<Response>

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function noContent(): Response {
  return new Response(null, { status: 204 })
}

beforeEach(() => {
  calls = []
  respond = () => jsonResponse({})
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: FetchCall = {
      url: typeof input === 'string' ? input : input.toString(),
      init: init ?? {},
    }
    calls.push(call)
    return respond(call)
  }) as unknown as typeof fetch
})

afterEach(() => {
  vi.restoreAllMocks()
})

function lastCall(): FetchCall {
  return calls[calls.length - 1]
}

function bodyJson(call: FetchCall): unknown {
  const body = call.init.body
  if (typeof body !== 'string') return undefined
  return JSON.parse(body)
}

describe('ApiError', () => {
  it('parses { error: { code, message } } shape into ApiError', async () => {
    respond = () =>
      new Response(
        JSON.stringify({ error: { code: 'validation_error', message: 'bad title' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      )

    let thrown: unknown
    try {
      await apiCreateTask({ title: '' })
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(ApiError)
    const err = thrown as ApiError
    expect(err.code).toBe('validation_error')
    expect(err.message).toBe('bad title')
    expect(err.status).toBe(400)
  })

  it('uses generic message when error body is malformed', async () => {
    respond = () => new Response('not json', { status: 500 })
    await expect(apiCreateTask({ title: 'x' })).rejects.toBeInstanceOf(ApiError)
  })
})

describe('apiGetState', () => {
  it('GETs /api/state and converts the tasks array into a record', async () => {
    const sampleTask: Task = {
      id: 't1',
      title: 'one',
      description: '',
      status: 'todo',
      priority: 0,
      dueDate: null,
      startDate: null,
      dependsOn: [],
      sortOrder: 0,
      createdAt: 'now',
      updatedAt: 'now',
    }
    const sampleColumn: BoardColumn = { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['t1'] }
    const sampleStatus: StatusDefinition = { id: 'todo', label: 'To Do', color: '#94a3b8', isDefault: true }
    respond = () =>
      jsonResponse({
        version: 1,
        exportedAt: '2026-04-22T00:00:00Z',
        tasks: [sampleTask],
        columns: [sampleColumn],
        statuses: [sampleStatus],
        settings: { viewMode: 'list', theme: 'light' },
      })

    const state = await apiGetState()
    const call = lastCall()

    expect(call.url).toBe('/api/state')
    expect(call.init.method ?? 'GET').toBe('GET')
    expect(state.tasks).toEqual({ t1: sampleTask })
    expect(state.columns).toEqual([sampleColumn])
    expect(state.statuses).toEqual([sampleStatus])
    expect(state.viewMode).toBe('list')
    expect(state.theme).toBe('light')
  })
})

describe('apiPutState', () => {
  it('PUTs /api/state with a tasks ARRAY in the wire body', async () => {
    respond = () => noContent()
    const tasks: Record<string, Task> = {
      t1: {
        id: 't1',
        title: 'one',
        description: '',
        status: 'todo',
        priority: 0,
        dueDate: null,
        startDate: null,
        dependsOn: [],
        sortOrder: 0,
        createdAt: 'now',
        updatedAt: 'now',
      },
    }
    const columns: BoardColumn[] = [{ id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['t1'] }]
    const statuses: StatusDefinition[] = [{ id: 'todo', label: 'To Do', color: '#94a3b8', isDefault: true }]

    await apiPutState({ tasks, columns, statuses, viewMode: 'board', theme: 'ocean' })
    const call = lastCall()
    expect(call.url).toBe('/api/state')
    expect(call.init.method).toBe('PUT')
    const body = bodyJson(call) as Record<string, unknown>
    expect(Array.isArray(body.tasks)).toBe(true)
    expect((body.tasks as Task[])[0].id).toBe('t1')
    expect(body.columns).toEqual(columns)
    expect(body.statuses).toEqual(statuses)
    expect(body.settings).toEqual({ viewMode: 'board', theme: 'ocean' })
  })
})

describe('apiCreateTask', () => {
  it('POSTs /api/tasks with the supplied fields and returns the created Task', async () => {
    const created: Task = {
      id: 'srv-1',
      title: 'Created',
      description: 'd',
      status: 'todo',
      priority: 0,
      dueDate: null,
      startDate: null,
      dependsOn: [],
      sortOrder: 1,
      createdAt: 'now',
      updatedAt: 'now',
    }
    respond = () => jsonResponse(created, 201)

    const out = await apiCreateTask({ title: 'Created', description: 'd' })
    const call = lastCall()
    expect(call.url).toBe('/api/tasks')
    expect(call.init.method).toBe('POST')
    expect(bodyJson(call)).toEqual({ title: 'Created', description: 'd' })
    expect(out).toEqual(created)
  })
})

describe('apiPatchTask', () => {
  it('PATCHes /api/tasks/:id with the partial body', async () => {
    respond = () =>
      jsonResponse({
        id: 't1',
        title: 'New',
        description: '',
        status: 'todo',
        priority: 0,
        dueDate: null,
        startDate: null,
        dependsOn: [],
        sortOrder: 0,
        createdAt: 'now',
        updatedAt: 'now',
      })

    await apiPatchTask('t1', { title: 'New' })
    const call = lastCall()
    expect(call.url).toBe('/api/tasks/t1')
    expect(call.init.method).toBe('PATCH')
    expect(bodyJson(call)).toEqual({ title: 'New' })
  })
})

describe('apiDeleteTask', () => {
  it('DELETEs /api/tasks/:id', async () => {
    respond = () => noContent()
    await apiDeleteTask('t1')
    const call = lastCall()
    expect(call.url).toBe('/api/tasks/t1')
    expect(call.init.method).toBe('DELETE')
  })
})

describe('apiReorderTask', () => {
  it('POSTs /api/tasks/:id/reorder with sortOrder', async () => {
    respond = () =>
      jsonResponse({
        id: 't1',
        title: 'x',
        description: '',
        status: 'todo',
        priority: 0,
        dueDate: null,
        startDate: null,
        dependsOn: [],
        sortOrder: 7,
        createdAt: 'now',
        updatedAt: 'now',
      })
    await apiReorderTask('t1', 7)
    const call = lastCall()
    expect(call.url).toBe('/api/tasks/t1/reorder')
    expect(call.init.method).toBe('POST')
    expect(bodyJson(call)).toEqual({ sortOrder: 7 })
  })
})

describe('apiCreateStatus', () => {
  it('POSTs /api/statuses with label/color and returns {status, column}', async () => {
    const status: StatusDefinition = { id: 'srv-status', label: 'Review', color: '#f', isDefault: false }
    const column: BoardColumn = { id: 'srv-col', title: 'Review', status: 'srv-status', taskIds: [] }
    respond = () => jsonResponse({ status, column }, 201)

    const out = await apiCreateStatus('Review', '#f')
    const call = lastCall()
    expect(call.url).toBe('/api/statuses')
    expect(call.init.method).toBe('POST')
    expect(bodyJson(call)).toEqual({ label: 'Review', color: '#f' })
    expect(out.status).toEqual(status)
    expect(out.column).toEqual(column)
  })
})

describe('apiUpdateStatus', () => {
  it('PATCHes /api/statuses/:id with the partial body', async () => {
    respond = () => jsonResponse({ id: 'todo', label: 'Backlog', color: '#aaa', isDefault: true })
    await apiUpdateStatus('todo', { label: 'Backlog' })
    const call = lastCall()
    expect(call.url).toBe('/api/statuses/todo')
    expect(call.init.method).toBe('PATCH')
    expect(bodyJson(call)).toEqual({ label: 'Backlog' })
  })
})

describe('apiDeleteStatus', () => {
  it('DELETEs /api/statuses/:id', async () => {
    respond = () => noContent()
    await apiDeleteStatus('mine')
    const call = lastCall()
    expect(call.url).toBe('/api/statuses/mine')
    expect(call.init.method).toBe('DELETE')
  })
})

describe('apiReorderStatuses', () => {
  it('POSTs /api/statuses/reorder with ids', async () => {
    respond = () => jsonResponse([])
    await apiReorderStatuses(['a', 'b', 'c'])
    const call = lastCall()
    expect(call.url).toBe('/api/statuses/reorder')
    expect(call.init.method).toBe('POST')
    expect(bodyJson(call)).toEqual({ ids: ['a', 'b', 'c'] })
  })
})

describe('apiReorderColumns', () => {
  it('POSTs /api/columns/reorder with ids', async () => {
    respond = () => jsonResponse([])
    await apiReorderColumns(['c1', 'c2'])
    const call = lastCall()
    expect(call.url).toBe('/api/columns/reorder')
    expect(call.init.method).toBe('POST')
    expect(bodyJson(call)).toEqual({ ids: ['c1', 'c2'] })
  })
})

describe('apiMoveTaskToColumn', () => {
  it('POSTs /api/columns/:id/tasks/:taskId with index', async () => {
    respond = () => jsonResponse({ id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['t1'] })
    await apiMoveTaskToColumn('col-todo', 't1', 0)
    const call = lastCall()
    expect(call.url).toBe('/api/columns/col-todo/tasks/t1')
    expect(call.init.method).toBe('POST')
    expect(bodyJson(call)).toEqual({ index: 0 })
  })
})

describe('apiReorderTasksInColumn', () => {
  it('POSTs /api/columns/:id/tasks/reorder with old/new index', async () => {
    respond = () => jsonResponse({ id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] })
    await apiReorderTasksInColumn('col-todo', 0, 2)
    const call = lastCall()
    expect(call.url).toBe('/api/columns/col-todo/tasks/reorder')
    expect(call.init.method).toBe('POST')
    expect(bodyJson(call)).toEqual({ oldIndex: 0, newIndex: 2 })
  })
})

describe('apiSyncColumns', () => {
  it('POSTs /api/columns/sync', async () => {
    respond = () => jsonResponse([])
    await apiSyncColumns()
    const call = lastCall()
    expect(call.url).toBe('/api/columns/sync')
    expect(call.init.method).toBe('POST')
  })
})

describe('apiPatchSettings', () => {
  it('PATCHes /api/settings with the partial body', async () => {
    respond = () => jsonResponse({ viewMode: 'board', theme: 'dark' })
    await apiPatchSettings({ viewMode: 'board' })
    const call = lastCall()
    expect(call.url).toBe('/api/settings')
    expect(call.init.method).toBe('PATCH')
    expect(bodyJson(call)).toEqual({ viewMode: 'board' })
  })
})
