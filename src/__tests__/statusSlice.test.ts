import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useStore } from '../store'
import { DEFAULT_STATUSES } from '../store/statusSlice'

describe('statusSlice', () => {
  beforeEach(() => {
    useStore.setState({
      tasks: {},
      statuses: [...DEFAULT_STATUSES],
      columns: [
        { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
        { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
        { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
      ],
    })
  })

  it('initializes with 4 default statuses', () => {
    const statuses = useStore.getState().statuses
    expect(statuses).toHaveLength(4)
    expect(statuses.map((s) => s.id)).toEqual(['todo', 'in-progress', 'done', 'archived'])
  })

  describe('addStatus', () => {
    it('creates a new status and returns id', () => {
      const id = useStore.getState().addStatus('Review', '#a78bfa')
      const statuses = useStore.getState().statuses
      expect(statuses).toHaveLength(5)
      const added = statuses.find((s) => s.id === id)
      expect(added).toBeDefined()
      expect(added!.label).toBe('Review')
      expect(added!.color).toBe('#a78bfa')
    })

    it('auto-creates a board column for the new status', () => {
      const id = useStore.getState().addStatus('Review', '#a78bfa')
      const columns = useStore.getState().columns
      const col = columns.find((c) => c.status === id)
      expect(col).toBeDefined()
      expect(col!.title).toBe('Review')
      expect(col!.taskIds).toEqual([])
    })
  })

  describe('updateStatus', () => {
    it('changes label', () => {
      useStore.getState().updateStatus('todo', { label: 'Backlog' })
      const statuses = useStore.getState().statuses
      const todo = statuses.find((s) => s.id === 'todo')
      expect(todo!.label).toBe('Backlog')
    })

    it('changes color', () => {
      useStore.getState().updateStatus('done', { color: '#22c55e' })
      const statuses = useStore.getState().statuses
      const done = statuses.find((s) => s.id === 'done')
      expect(done!.color).toBe('#22c55e')
    })
  })

  describe('removeStatus', () => {
    it('deletes a custom status', () => {
      const id = useStore.getState().addStatus('Review', '#a78bfa')
      expect(useStore.getState().statuses.find((s) => s.id === id)).toBeDefined()

      useStore.getState().removeStatus(id)
      expect(useStore.getState().statuses.find((s) => s.id === id)).toBeUndefined()
    })

    it('prevents default status deletion', () => {
      useStore.getState().removeStatus('todo')
      const statuses = useStore.getState().statuses
      expect(statuses.find((s) => s.id === 'todo')).toBeDefined()
    })

    it('reassigns tasks to todo when status is removed', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      const taskId = useStore.getState().addTask('Test task')
      useStore.getState().updateTask(taskId, { status: statusId })
      expect(useStore.getState().tasks[taskId].status).toBe(statusId)

      useStore.getState().removeStatus(statusId)
      expect(useStore.getState().tasks[taskId].status).toBe('todo')
    })

    it('removes the board column for the status', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      const columnsBefore = useStore.getState().columns
      expect(columnsBefore.find((c) => c.status === statusId)).toBeDefined()

      useStore.getState().removeStatus(statusId)
      const columnsAfter = useStore.getState().columns
      expect(columnsAfter.find((c) => c.status === statusId)).toBeUndefined()
    })
  })

  describe('reorderStatuses', () => {
    it('changes the order', () => {
      useStore.getState().reorderStatuses(['done', 'todo', 'in-progress', 'archived'])
      const ids = useStore.getState().statuses.map((s) => s.id)
      expect(ids).toEqual(['done', 'todo', 'in-progress', 'archived'])
    })
  })

  describe('API failure rollback', () => {
    function failFetch() {
      globalThis.fetch = vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: 'internal_error', message: 'boom' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as unknown as typeof fetch
    }

    it('addStatus: rolls the optimistic insert back when POST fails', async () => {
      failFetch()
      const id = useStore.getState().addStatus('Review', '#a78bfa')
      // Optimistic insert is visible synchronously.
      expect(useStore.getState().statuses.find((s) => s.id === id)).toBeDefined()
      expect(useStore.getState().columns.find((c) => c.status === id)).toBeDefined()
      // Drain microtasks; the rejected POST should trigger rollback.
      await new Promise((r) => setTimeout(r, 0))
      expect(useStore.getState().statuses.find((s) => s.id === id)).toBeUndefined()
      expect(useStore.getState().columns.find((c) => c.status === id)).toBeUndefined()
    })

    it('updateStatus: rolls back to previous label when PATCH fails', async () => {
      failFetch()
      await useStore.getState().updateStatus('todo', { label: 'Will Revert' })
      const todo = useStore.getState().statuses.find((s) => s.id === 'todo')
      expect(todo?.label).toBe('To Do')
    })
  })
})
