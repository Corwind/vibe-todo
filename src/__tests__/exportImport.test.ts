import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useStore } from '../store'
import { buildExportData, importFromJson } from '../lib/exportImport'
import type { Task, BoardColumn, StatusDefinition } from '../types'

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Test task',
    description: 'A description',
    status: 'todo',
    priority: 2,
    dueDate: '2026-03-15',
    startDate: null,
    dependsOn: [],
    sortOrder: 0,
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
    ...overrides,
  }
}

const validStatuses: StatusDefinition[] = [
  { id: 'todo', label: 'To Do', color: '#94a3b8', isDefault: true },
  { id: 'in-progress', label: 'In Progress', color: '#fbbf24', isDefault: true },
  { id: 'done', label: 'Done', color: '#4ade80', isDefault: true },
]

const validColumns: BoardColumn[] = [
  { id: 'col-1', title: 'To Do', status: 'todo', taskIds: ['task-1'] },
  { id: 'col-2', title: 'In Progress', status: 'in-progress', taskIds: [] },
  { id: 'col-3', title: 'Done', status: 'done', taskIds: [] },
]

function makeFile(content: string): File {
  return new File([content], 'test.json', { type: 'application/json' })
}

function makeValidExportJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 1,
    exportedAt: '2026-03-02T00:00:00Z',
    tasks: { 'task-1': makeTask() },
    columns: validColumns,
    statuses: validStatuses,
    viewMode: 'list',
    theme: 'light',
    ...overrides,
  })
}

// snapshotFromState builds the wire-format response that GET /api/state would
// return for a given store snapshot.  Used by the per-test fetch stubs to
// emulate the backend without standing it up.
function snapshotResponse(args: {
  tasks: Record<string, Task>
  columns: BoardColumn[]
  statuses: StatusDefinition[]
  viewMode: string
  theme: string
}): Response {
  return new Response(
    JSON.stringify({
      version: 1,
      exportedAt: '2026-03-02T00:00:00Z',
      tasks: Object.values(args.tasks),
      columns: args.columns,
      statuses: args.statuses,
      settings: { viewMode: args.viewMode, theme: args.theme },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

describe('exportImport', () => {
  beforeEach(() => {
    // Reset store to a known state before each test.
    useStore.setState({
      tasks: { 'task-1': makeTask() },
      columns: validColumns,
      statuses: validStatuses,
      viewMode: 'list',
      theme: 'light',
    })
  })

  describe('buildExportData', () => {
    beforeEach(() => {
      // Seed the GET /api/state response with the current store snapshot
      // so tests can reason about what comes out the other side.
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString()
        if (url.endsWith('/api/state')) {
          const s = useStore.getState()
          return snapshotResponse({
            tasks: s.tasks,
            columns: s.columns,
            statuses: s.statuses,
            viewMode: s.viewMode,
            theme: s.theme,
          })
        }
        return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
      }) as unknown as typeof fetch
    })

    it('returns correct version and exportedAt', async () => {
      const data = await buildExportData()

      expect(data.version).toBe(1)
      expect(data.exportedAt).toBeTruthy()
      expect(new Date(data.exportedAt).toISOString()).toBe(data.exportedAt)
    })

    it('includes tasks from the server snapshot', async () => {
      const data = await buildExportData()

      expect(data.tasks).toBeDefined()
      expect(data.tasks['task-1']).toBeDefined()
      expect(data.tasks['task-1'].title).toBe('Test task')
    })

    it('includes columns from the server snapshot', async () => {
      const data = await buildExportData()

      expect(data.columns).toHaveLength(3)
      expect(data.columns[0].title).toBe('To Do')
    })

    it('includes statuses from the server snapshot', async () => {
      const data = await buildExportData()

      expect(data.statuses).toHaveLength(3)
      expect(data.statuses[0].label).toBe('To Do')
    })

    it('includes viewMode and theme from the server snapshot', async () => {
      useStore.setState({ viewMode: 'board', theme: 'ocean' })
      const data = await buildExportData()

      expect(data.viewMode).toBe('board')
      expect(data.theme).toBe('ocean')
    })
  })

  describe('importFromJson', () => {
    // Import flow: PUT /api/state then GET /api/state and write into store.
    // A single shared stub captures the most recent PUT body and replays it
    // on the next GET, so the round-trip mirrors the production behaviour
    // (the SnapshotState the user uploaded reappears in the store).
    let lastPutSnapshot: ReturnType<typeof useStore.getState> | null = null

    beforeEach(() => {
      lastPutSnapshot = null
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString()
        const method = (init?.method ?? 'GET').toUpperCase()
        if (url.endsWith('/api/state') && method === 'PUT') {
          const body = JSON.parse(init?.body as string)
          lastPutSnapshot = {
            tasks: Object.fromEntries(
              (body.tasks as Task[]).map((t) => [t.id, t]),
            ) as Record<string, Task>,
            columns: body.columns,
            statuses: body.statuses,
            viewMode: body.settings.viewMode,
            theme: body.settings.theme,
          } as ReturnType<typeof useStore.getState>
          return new Response(null, { status: 204 })
        }
        if (url.endsWith('/api/state') && method === 'GET') {
          const s = lastPutSnapshot ?? useStore.getState()
          return snapshotResponse({
            tasks: s.tasks,
            columns: s.columns,
            statuses: s.statuses,
            viewMode: s.viewMode as string,
            theme: s.theme as string,
          })
        }
        return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
      }) as unknown as typeof fetch
    })

    describe('validation', () => {
      it('rejects invalid JSON', async () => {
        const file = makeFile('not valid json at all')
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('Invalid JSON')
      })

      it('rejects wrong version number', async () => {
        const file = makeFile(makeValidExportJson({ version: 99 }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('version')
      })

      it('rejects missing version', async () => {
        const json = makeValidExportJson()
        const parsed = JSON.parse(json)
        delete parsed.version
        const file = makeFile(JSON.stringify(parsed))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('version')
      })

      it('rejects when tasks is not an object', async () => {
        const file = makeFile(makeValidExportJson({ tasks: 'not-an-object' }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('tasks')
      })

      it('rejects when tasks is null', async () => {
        const file = makeFile(makeValidExportJson({ tasks: null }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('tasks')
      })

      it('rejects when columns is not an array', async () => {
        const file = makeFile(makeValidExportJson({ columns: 'not-array' }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('columns')
      })

      it('rejects when statuses is not an array', async () => {
        const file = makeFile(makeValidExportJson({ statuses: {} }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('statuses')
      })

      it('rejects when statuses is empty', async () => {
        const file = makeFile(makeValidExportJson({ statuses: [] }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('statuses')
      })

      it('rejects invalid viewMode', async () => {
        const file = makeFile(makeValidExportJson({ viewMode: 'calendar' }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('viewMode')
      })

      it('rejects invalid theme', async () => {
        const file = makeFile(makeValidExportJson({ theme: 'neon' }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('theme')
      })

      it('rejects task missing required field id', async () => {
        const badTask = { ...makeTask(), id: undefined }
        const file = makeFile(makeValidExportJson({ tasks: { 'bad': badTask } }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('task')
      })

      it('rejects task missing required field title', async () => {
        const badTask = { ...makeTask(), title: undefined }
        const file = makeFile(makeValidExportJson({ tasks: { 'bad': badTask } }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('task')
      })

      it('rejects task missing required field status', async () => {
        const badTask = { ...makeTask(), status: undefined }
        const file = makeFile(makeValidExportJson({ tasks: { 'bad': badTask } }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('task')
      })

      it('rejects task missing required field priority', async () => {
        const badTask = { ...makeTask(), priority: undefined }
        const file = makeFile(makeValidExportJson({ tasks: { 'bad': badTask } }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('task')
      })

      it('rejects status missing required field id', async () => {
        const badStatuses = [{ label: 'Oops', color: '#fff' }]
        const file = makeFile(makeValidExportJson({ statuses: badStatuses }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('status')
      })

      it('rejects status missing required field label', async () => {
        const badStatuses = [{ id: 'x', color: '#fff' }]
        const file = makeFile(makeValidExportJson({ statuses: badStatuses }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('status')
      })

      it('rejects status missing required field color', async () => {
        const badStatuses = [{ id: 'x', label: 'Bad' }]
        const file = makeFile(makeValidExportJson({ statuses: badStatuses }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('status')
      })

      it('rejects column missing required field id', async () => {
        const badColumns = [{ title: 'X', status: 'todo', taskIds: [] }]
        const file = makeFile(makeValidExportJson({ columns: badColumns }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('column')
      })

      it('rejects column missing required field title', async () => {
        const badColumns = [{ id: 'c1', status: 'todo', taskIds: [] }]
        const file = makeFile(makeValidExportJson({ columns: badColumns }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('column')
      })

      it('rejects column missing required field status', async () => {
        const badColumns = [{ id: 'c1', title: 'X', taskIds: [] }]
        const file = makeFile(makeValidExportJson({ columns: badColumns }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('column')
      })

      it('rejects column with non-array taskIds', async () => {
        const badColumns = [{ id: 'c1', title: 'X', status: 'todo', taskIds: 'not-array' }]
        const file = makeFile(makeValidExportJson({ columns: badColumns }))
        const result = await importFromJson(file)

        expect(result.success).toBe(false)
        expect(result.error).toContain('column')
      })
    })

    describe('successful import', () => {
      it('accepts valid data and updates the store via re-hydration', async () => {
        const importTask = makeTask({ id: 'imported-1', title: 'Imported task' })
        const importStatuses: StatusDefinition[] = [
          { id: 'todo', label: 'To Do', color: '#aaa' },
        ]
        const importColumns: BoardColumn[] = [
          { id: 'col-new', title: 'To Do', status: 'todo', taskIds: ['imported-1'] },
        ]
        const file = makeFile(makeValidExportJson({
          tasks: { 'imported-1': importTask },
          statuses: importStatuses,
          columns: importColumns,
          viewMode: 'board',
          theme: 'dark',
        }))

        const result = await importFromJson(file)

        expect(result.success).toBe(true)
        expect(result.error).toBeUndefined()

        const state = useStore.getState()
        expect(state.tasks['imported-1']).toBeDefined()
        expect(state.tasks['imported-1'].title).toBe('Imported task')
        expect(state.viewMode).toBe('board')
        expect(state.theme).toBe('dark')
        expect(state.statuses[0].color).toBe('#aaa')
      })

      it('replaces existing tasks completely', async () => {
        // Store starts with task-1.
        expect(useStore.getState().tasks['task-1']).toBeDefined()

        const importTask = makeTask({ id: 'new-task', title: 'Brand new' })
        const file = makeFile(makeValidExportJson({
          tasks: { 'new-task': importTask },
        }))

        await importFromJson(file)

        const state = useStore.getState()
        expect(state.tasks['task-1']).toBeUndefined()
        expect(state.tasks['new-task']).toBeDefined()
      })
    })

    describe('roundtrip', () => {
      it('export then import preserves all data', async () => {
        // Set up specific store state.
        const task1 = makeTask({ id: 't1', title: 'Task One', priority: 3, status: 'in-progress' })
        const task2 = makeTask({ id: 't2', title: 'Task Two', dependsOn: ['t1'] })
        useStore.setState({
          tasks: { t1: task1, t2: task2 },
          statuses: validStatuses,
          columns: [
            { id: 'c1', title: 'To Do', status: 'todo', taskIds: ['t2'] },
            { id: 'c2', title: 'In Progress', status: 'in-progress', taskIds: ['t1'] },
            { id: 'c3', title: 'Done', status: 'done', taskIds: [] },
          ],
          viewMode: 'board',
          theme: 'ocean',
        })

        // Export (uses GET /api/state which echoes the current store via the
        // fetch stub set up in this describe's beforeEach... but that stub
        // emulates PUT->GET roundtrip; for the export-side we need GET to
        // mirror the store directly).
        globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === 'string' ? input : input.toString()
          const method = (init?.method ?? 'GET').toUpperCase()
          if (url.endsWith('/api/state') && method === 'GET') {
            const s = useStore.getState()
            return snapshotResponse({
              tasks: s.tasks,
              columns: s.columns,
              statuses: s.statuses,
              viewMode: s.viewMode,
              theme: s.theme,
            })
          }
          if (url.endsWith('/api/state') && method === 'PUT') {
            const body = JSON.parse(init?.body as string)
            useStore.setState({
              tasks: Object.fromEntries(
                (body.tasks as Task[]).map((t) => [t.id, t]),
              ),
              columns: body.columns,
              statuses: body.statuses,
              viewMode: body.settings.viewMode,
              theme: body.settings.theme,
            })
            return new Response(null, { status: 204 })
          }
          return new Response('{}', { status: 200 })
        }) as unknown as typeof fetch

        const exportData = await buildExportData()
        const exportJson = JSON.stringify(exportData, null, 2)

        // Clear the store to verify import re-populates everything.
        useStore.setState({
          tasks: {},
          columns: [],
          statuses: [{ id: 'x', label: 'X', color: '#000' }],
          viewMode: 'list',
          theme: 'light',
        })

        const file = makeFile(exportJson)
        const result = await importFromJson(file)

        expect(result.success).toBe(true)

        const state = useStore.getState()
        expect(state.tasks['t1'].title).toBe('Task One')
        expect(state.tasks['t1'].priority).toBe(3)
        expect(state.tasks['t2'].dependsOn).toEqual(['t1'])
        expect(state.viewMode).toBe('board')
        expect(state.theme).toBe('ocean')
        expect(state.statuses).toHaveLength(3)
      })
    })
  })
})
