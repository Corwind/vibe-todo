import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { hydrateStore, useHydration } from '../hydration'
import { useStore } from '../../store'
import { DEFAULT_STATUSES } from '../../store/statusSlice'
import type { Task } from '../../types'

const sampleTask: Task = {
  id: 'srv-1',
  title: 'Server task',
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

let respond: () => Response | Promise<Response>

beforeEach(() => {
  respond = () =>
    new Response(
      JSON.stringify({
        version: 1,
        exportedAt: 'now',
        tasks: [sampleTask],
        columns: [{ id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['srv-1'] }],
        statuses: [DEFAULT_STATUSES[0]],
        settings: { viewMode: 'board', theme: 'ocean' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  globalThis.fetch = vi.fn(async () => respond()) as unknown as typeof fetch
  // Reset store to a known but non-server state.
  useStore.setState({
    tasks: { 'pre-existing': { ...sampleTask, id: 'pre-existing', title: 'pre' } },
    columns: [],
    statuses: [],
    viewMode: 'list',
    theme: 'light',
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('hydrateStore', () => {
  it('replaces store fields with the response from /api/state', async () => {
    await hydrateStore()
    const state = useStore.getState()
    expect(state.tasks).toEqual({ 'srv-1': sampleTask })
    expect(state.columns).toEqual([
      { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['srv-1'] },
    ])
    expect(state.statuses).toEqual([DEFAULT_STATUSES[0]])
    expect(state.viewMode).toBe('board')
    expect(state.theme).toBe('ocean')
  })
})

describe('useHydration', () => {
  it('starts in loading and transitions to ready on success', async () => {
    const { result } = renderHook(() => useHydration())
    // Hook auto-runs on mount.
    expect(['idle', 'loading']).toContain(result.current.status)
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(useStore.getState().tasks['srv-1']).toBeDefined()
  })

  it('transitions to error on non-200 and exposes the message', async () => {
    respond = () =>
      new Response(JSON.stringify({ error: { code: 'internal_error', message: 'boom' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })

    const { result } = renderHook(() => useHydration())
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.error).toBe('boom')
  })

  it('retry() re-runs hydration', async () => {
    let calls = 0
    respond = () => {
      calls++
      if (calls === 1) {
        return new Response('boom', { status: 500 })
      }
      return new Response(
        JSON.stringify({
          version: 1,
          exportedAt: 'now',
          tasks: [],
          columns: [],
          statuses: DEFAULT_STATUSES,
          settings: { viewMode: 'list', theme: 'light' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }

    const { result } = renderHook(() => useHydration())
    await waitFor(() => expect(result.current.status).toBe('error'))
    act(() => {
      result.current.retry()
    })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(calls).toBeGreaterThanOrEqual(2)
  })
})
