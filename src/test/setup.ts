import '@testing-library/jest-dom'
import { vi, beforeEach } from 'vitest'

// Default global fetch stub for the test suite.  The slices are now async and
// fire HTTP calls in the background; without a stub Vitest's jsdom env would
// throw "fetch is not defined" or hit the network.  Tests that exercise the
// API client (src/lib/__tests__/api.test.ts) install their own per-test mock;
// tests that exercise slice rollback (src/__tests__/*.test.ts) override
// `globalThis.fetch` to make selected calls reject.
//
// Default behaviour, per endpoint:
//   * GET /api/state         → empty snapshot (lets the hydration init noop).
//   * POST /api/tasks        → echoes back a Task using the body fields plus
//                              the optional `id` hint (so optimistic-id swap
//                              in taskSlice is a stable no-op in tests).
//   * Anything else          → HTTP 200 + `{}`.
beforeEach(() => {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    const method = (init?.method ?? 'GET').toUpperCase()

    if (url.endsWith('/api/state') && method === 'GET') {
      return new Response(
        JSON.stringify({
          version: 1,
          exportedAt: '2026-01-01T00:00:00Z',
          tasks: [],
          columns: [],
          statuses: [],
          settings: { viewMode: 'list', theme: 'light' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }

    if (url.endsWith('/api/statuses') && method === 'POST') {
      let body: Record<string, unknown> = {}
      if (typeof init?.body === 'string') {
        try {
          body = JSON.parse(init.body) as Record<string, unknown>
        } catch {
          body = {}
        }
      }
      const label = (body.label as string | undefined) ?? 'Custom'
      const color = (body.color as string | undefined) ?? '#000000'
      const statusId = `srv-status-${Math.random().toString(36).slice(2, 10)}`
      const columnId = `srv-col-${Math.random().toString(36).slice(2, 10)}`
      return new Response(
        JSON.stringify({
          status: { id: statusId, label, color, isDefault: false },
          column: { id: columnId, title: label, status: statusId, taskIds: [] },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      )
    }

    if (url.endsWith('/api/tasks') && method === 'POST') {
      let body: Record<string, unknown> = {}
      if (typeof init?.body === 'string') {
        try {
          body = JSON.parse(init.body) as Record<string, unknown>
        } catch {
          body = {}
        }
      }
      const now = new Date().toISOString()
      const task = {
        id: (body.id as string | undefined) ?? `srv-${Math.random().toString(36).slice(2, 10)}`,
        title: body.title ?? '',
        description: body.description ?? '',
        status: body.status ?? 'todo',
        priority: body.priority ?? 0,
        dueDate: body.dueDate ?? null,
        startDate: body.startDate ?? null,
        dependsOn: body.dependsOn ?? [],
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      }
      return new Response(JSON.stringify(task), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    return new Response('{}', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as unknown as typeof fetch
})
