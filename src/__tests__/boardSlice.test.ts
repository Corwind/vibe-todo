import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useStore } from '../store'
import { DEFAULT_STATUSES } from '../store/statusSlice'
import type { Task, TaskPriority } from '../types'

function createTestTask(overrides: Partial<Task> = {}): Task {
  const now = new Date().toISOString()
  return {
    id: overrides.id ?? 'task-1',
    title: overrides.title ?? 'Test Task',
    description: overrides.description ?? '',
    status: overrides.status ?? 'todo',
    priority: (overrides.priority ?? 0) as TaskPriority,
    dueDate: overrides.dueDate ?? null,
    startDate: overrides.startDate ?? null,
    dependsOn: overrides.dependsOn ?? [],
    sortOrder: overrides.sortOrder ?? 0,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  }
}

describe('boardSlice', () => {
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

  describe('addTaskToColumn', () => {
    it('appends a task id to the specified column', () => {
      useStore.getState().addTaskToColumn('task-1', 'col-todo')
      const columns = useStore.getState().columns
      const todoCol = columns.find((c) => c.id === 'col-todo')
      expect(todoCol?.taskIds).toEqual(['task-1'])
    })

    it('does not affect other columns', () => {
      useStore.getState().addTaskToColumn('task-1', 'col-todo')
      const columns = useStore.getState().columns
      const inProgressCol = columns.find((c) => c.id === 'col-in-progress')
      expect(inProgressCol?.taskIds).toEqual([])
    })
  })

  describe('removeTaskFromColumns', () => {
    it('removes a task id from all columns', () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['task-1', 'task-2'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: ['task-1'] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().removeTaskFromColumns('task-1')
      const columns = useStore.getState().columns
      expect(columns[0].taskIds).toEqual(['task-2'])
      expect(columns[1].taskIds).toEqual([])
    })
  })

  describe('moveTaskToColumn', () => {
    it('moves a task from one column to another at the specified index', () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['task-1', 'task-2'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: ['task-3'] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().moveTaskToColumn('task-1', 'col-todo', 'col-in-progress', 0)
      const columns = useStore.getState().columns
      expect(columns[0].taskIds).toEqual(['task-2'])
      expect(columns[1].taskIds).toEqual(['task-1', 'task-3'])
    })

    it('inserts at the end when newIndex equals the column length', () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['task-1'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: ['task-2', 'task-3'] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().moveTaskToColumn('task-1', 'col-todo', 'col-in-progress', 2)
      const columns = useStore.getState().columns
      expect(columns[1].taskIds).toEqual(['task-2', 'task-3', 'task-1'])
    })
  })

  describe('reorderInColumn', () => {
    it('moves a task within a column from oldIndex to newIndex', () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['a', 'b', 'c', 'd'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().reorderInColumn('col-todo', 0, 2)
      const col = useStore.getState().columns.find((c) => c.id === 'col-todo')
      expect(col?.taskIds).toEqual(['b', 'c', 'a', 'd'])
    })

    it('handles moving an item to the start', () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['a', 'b', 'c'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().reorderInColumn('col-todo', 2, 0)
      const col = useStore.getState().columns.find((c) => c.id === 'col-todo')
      expect(col?.taskIds).toEqual(['c', 'a', 'b'])
    })
  })

  describe('syncColumnsFromTasks', () => {
    it('removes task ids that no longer exist in the store', () => {
      useStore.setState({
        tasks: { 'task-1': createTestTask({ id: 'task-1', status: 'todo' }) },
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['task-1', 'task-gone'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().syncColumnsFromTasks()
      const col = useStore.getState().columns.find((c) => c.id === 'col-todo')
      expect(col?.taskIds).toEqual(['task-1'])
    })

    it('assigns unassigned tasks to their matching status column', () => {
      useStore.setState({
        tasks: {
          't1': createTestTask({ id: 't1', status: 'todo' }),
          't2': createTestTask({ id: 't2', status: 'in-progress' }),
          't3': createTestTask({ id: 't3', status: 'done' }),
        },
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().syncColumnsFromTasks()
      const columns = useStore.getState().columns
      expect(columns[0].taskIds).toContain('t1')
      expect(columns[1].taskIds).toContain('t2')
      expect(columns[2].taskIds).toContain('t3')
    })

    it('does not duplicate already-assigned tasks', () => {
      useStore.setState({
        tasks: {
          't1': createTestTask({ id: 't1', status: 'todo' }),
        },
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['t1'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().syncColumnsFromTasks()
      const col = useStore.getState().columns.find((c) => c.id === 'col-todo')
      expect(col?.taskIds).toEqual(['t1'])
    })

    it('moves task to correct column when status changes', () => {
      useStore.setState({
        tasks: {
          't1': createTestTask({ id: 't1', status: 'done' }),
        },
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['t1'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().syncColumnsFromTasks()
      const columns = useStore.getState().columns
      expect(columns[0].taskIds).toEqual([])
      expect(columns[2].taskIds).toEqual(['t1'])
    })
  })

  describe('reorderColumns', () => {
    it('moves a column from one position to another', () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().reorderColumns(0, 2)
      const columns = useStore.getState().columns
      expect(columns.map((c) => c.id)).toEqual(['col-in-progress', 'col-done', 'col-todo'])
    })

    it('handles moving to the start', () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().reorderColumns(2, 0)
      const columns = useStore.getState().columns
      expect(columns.map((c) => c.id)).toEqual(['col-done', 'col-todo', 'col-in-progress'])
    })

    it('syncs status order when columns are reordered', () => {
      useStore.setState({
        statuses: [...DEFAULT_STATUSES],
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
          { id: 'col-archived', title: 'Archived', status: 'archived', taskIds: [] },
        ],
      })
      // Move 'To Do' from index 0 to index 2
      useStore.getState().reorderColumns(0, 2)

      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)
      // Statuses should reflect the new column order
      expect(statusIds).toEqual(['in-progress', 'done', 'todo', 'archived'])
    })

    it('preserves statuses without columns when syncing order', () => {
      // Archived is a status that might not have a column displayed
      useStore.setState({
        statuses: [...DEFAULT_STATUSES],
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      useStore.getState().reorderColumns(0, 2)

      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)
      // 'archived' should still be present at the end (appended by reorderStatuses)
      expect(statusIds).toContain('archived')
      expect(statusIds.indexOf('in-progress')).toBeLessThan(statusIds.indexOf('todo'))
    })
  })

  describe('custom column creation and structure', () => {
    it('addStatus creates a new status and a matching column with col- prefix', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      expect(statusId).toMatch(/^status-/)

      const columns = useStore.getState().columns
      const customCol = columns.find((c) => c.status === statusId)
      expect(customCol).toBeDefined()
      expect(customCol!.id).toMatch(/^col-/)
      expect(customCol!.title).toBe('Review')
      expect(customCol!.taskIds).toEqual([])
    })

    it('custom column is appended to the end of the columns array', () => {
      const statusId = useStore.getState().addStatus('QA', '#f472b6')
      const columns = useStore.getState().columns
      const lastCol = columns[columns.length - 1]
      expect(lastCol.status).toBe(statusId)
    })

    it('custom status is appended to the end of the statuses array', () => {
      const statusId = useStore.getState().addStatus('Blocked', '#ef4444')
      const statuses = useStore.getState().statuses
      const lastStatus = statuses[statuses.length - 1]
      expect(lastStatus.id).toBe(statusId)
      expect(lastStatus.label).toBe('Blocked')
      expect(lastStatus.color).toBe('#ef4444')
    })

    it('multiple custom columns get unique IDs', () => {
      const id1 = useStore.getState().addStatus('Review', '#a78bfa')
      const id2 = useStore.getState().addStatus('QA', '#f472b6')
      const columns = useStore.getState().columns
      const customCols = columns.filter((c) => c.status === id1 || c.status === id2)
      expect(customCols).toHaveLength(2)
      expect(customCols[0].id).not.toBe(customCols[1].id)
    })
  })

  describe('reorderColumns with custom columns', () => {
    it('reorders default + custom columns correctly', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      const columns = useStore.getState().columns
      const customColIndex = columns.findIndex((c) => c.status === statusId)

      // Move the custom column (last) to the first position
      useStore.getState().reorderColumns(customColIndex, 0)

      const reordered = useStore.getState().columns
      expect(reordered[0].status).toBe(statusId)
      expect(reordered[0].title).toBe('Review')
    })

    it('syncs statuses array when custom column is reordered', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      const columns = useStore.getState().columns
      const customColIndex = columns.findIndex((c) => c.status === statusId)

      // Move custom column to the first position
      useStore.getState().reorderColumns(customColIndex, 0)

      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)
      // The custom status should now appear before the default statuses
      expect(statusIds.indexOf(statusId)).toBeLessThan(statusIds.indexOf('todo'))
    })

    it('reorders custom column to middle position', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      const columns = useStore.getState().columns
      const customColIndex = columns.findIndex((c) => c.status === statusId)

      // Move custom column to position 1 (between To Do and In Progress)
      useStore.getState().reorderColumns(customColIndex, 1)

      const reordered = useStore.getState().columns
      expect(reordered[0].status).toBe('todo')
      expect(reordered[1].status).toBe(statusId)
      expect(reordered[2].status).toBe('in-progress')
    })

    it('reorders a default column when custom columns are present', () => {
      useStore.getState().addStatus('Review', '#a78bfa')

      // Move "To Do" (index 0) to end (index 3)
      useStore.getState().reorderColumns(0, 3)

      const reordered = useStore.getState().columns
      expect(reordered[reordered.length - 1].status).toBe('todo')
      expect(reordered[0].status).toBe('in-progress')
    })
  })

  describe('resolveColumnId-like logic (column ID recognition)', () => {
    // These tests verify the column ID patterns that useBoard.resolveColumnId
    // operates on, by testing the store's column lookup behavior directly.

    it('recognizes default column IDs as valid columns', () => {
      const columns = useStore.getState().columns
      const colIds = columns.map((c) => c.id)
      expect(colIds).toContain('col-todo')
      expect(colIds).toContain('col-in-progress')
      expect(colIds).toContain('col-done')
    })

    it('recognizes custom column IDs (col- + nanoid suffix)', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      const columns = useStore.getState().columns
      const customCol = columns.find((c) => c.status === statusId)
      expect(customCol).toBeDefined()
      // Custom column ID starts with col- followed by nanoid
      expect(customCol!.id).toMatch(/^col-[A-Za-z0-9_-]+$/)
      // It should be found by column lookup
      expect(columns.some((c) => c.id === customCol!.id)).toBe(true)
    })

    it('dropzone- prefix removal should yield a valid column ID', () => {
      const columns = useStore.getState().columns
      const dropzoneId = 'dropzone-col-todo'
      const resolvedId = dropzoneId.slice('dropzone-'.length)
      expect(columns.some((c) => c.id === resolvedId)).toBe(true)
    })

    it('dropzone- prefix works with custom column IDs', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')
      const columns = useStore.getState().columns
      const customCol = columns.find((c) => c.status === statusId)!
      const dropzoneId = `dropzone-${customCol.id}`
      const resolvedId = dropzoneId.slice('dropzone-'.length)
      expect(columns.some((c) => c.id === resolvedId)).toBe(true)
    })

    it('task IDs are not recognized as column IDs', () => {
      const columns = useStore.getState().columns
      expect(columns.some((c) => c.id === 'task-123')).toBe(false)
      expect(columns.some((c) => c.id === 'task-abc')).toBe(false)
    })

    it('arbitrary strings are not recognized as column IDs', () => {
      const columns = useStore.getState().columns
      expect(columns.some((c) => c.id === 'foo-bar')).toBe(false)
      expect(columns.some((c) => c.id === 'random-string')).toBe(false)
    })
  })

  describe('status sync after column reorder with mixed default + custom columns', () => {
    it('statuses array matches column order after reorder with one custom column', () => {
      const statusId = useStore.getState().addStatus('Review', '#a78bfa')

      // Initial order: col-todo, col-in-progress, col-done, col-<custom>
      // Reorder: move custom column to position 1
      const columns = useStore.getState().columns
      const customIdx = columns.findIndex((c) => c.status === statusId)
      useStore.getState().reorderColumns(customIdx, 1)

      const reorderedCols = useStore.getState().columns
      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)

      // Column statuses should be in same order as status IDs (minus archived)
      const colStatuses = reorderedCols.map((c) => c.status)
      for (let i = 0; i < colStatuses.length; i++) {
        expect(statusIds.indexOf(colStatuses[i])).toBe(i)
      }
    })

    it('statuses array matches column order after reorder with multiple custom columns', () => {
      useStore.getState().addStatus('Review', '#a78bfa')
      const statusB = useStore.getState().addStatus('QA', '#f472b6')

      // Move QA (last) to position 0
      const columns = useStore.getState().columns
      const qaIdx = columns.findIndex((c) => c.status === statusB)
      useStore.getState().reorderColumns(qaIdx, 0)

      const reorderedCols = useStore.getState().columns
      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)

      // QA should be first in statuses
      expect(statusIds[0]).toBe(statusB)
      // All column statuses should appear in the same order in statuses
      const colStatuses = reorderedCols.map((c) => c.status)
      for (let i = 0; i < colStatuses.length - 1; i++) {
        expect(statusIds.indexOf(colStatuses[i])).toBeLessThan(
          statusIds.indexOf(colStatuses[i + 1])
        )
      }
    })

    it('archived status is preserved after reorder with custom columns', () => {
      useStore.getState().addStatus('Review', '#a78bfa')
      useStore.getState().reorderColumns(0, 2)

      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)
      expect(statusIds).toContain('archived')
      // Archived should be at the end since it has no column
      expect(statusIds.indexOf('archived')).toBe(statusIds.length - 1)
    })
  })

  describe('full flow: create custom status, add task, reorder, verify sync', () => {
    it('creates custom status, verifies column, adds task, reorders, and syncs statuses', () => {
      // Step 1: Create a custom status
      const statusId = useStore.getState().addStatus('Testing', '#8b5cf6')

      // Step 2: Verify the column was created
      let columns = useStore.getState().columns
      const customCol = columns.find((c) => c.status === statusId)
      expect(customCol).toBeDefined()
      expect(customCol!.id).toMatch(/^col-/)
      expect(customCol!.title).toBe('Testing')

      // Step 3: Add a task to the custom status column
      useStore.getState().addTaskToColumn('task-custom-1', customCol!.id)
      columns = useStore.getState().columns
      const updatedCol = columns.find((c) => c.status === statusId)
      expect(updatedCol!.taskIds).toEqual(['task-custom-1'])

      // Step 4: Reorder: move the custom column to position 0
      const customIdx = columns.findIndex((c) => c.status === statusId)
      useStore.getState().reorderColumns(customIdx, 0)

      // Step 5: Verify columns are reordered
      columns = useStore.getState().columns
      expect(columns[0].status).toBe(statusId)
      expect(columns[0].taskIds).toEqual(['task-custom-1'])

      // Step 6: Verify statuses are synced
      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)
      expect(statusIds.indexOf(statusId)).toBe(0)
      expect(statusIds.indexOf('todo')).toBe(1)
    })

    it('reorders custom column and verifies list view order matches', () => {
      // Create two custom statuses
      useStore.getState().addStatus('Review', '#a78bfa')
      const qaId = useStore.getState().addStatus('QA', '#f472b6')

      // Reorder: move QA to first position
      let columns = useStore.getState().columns
      const qaIdx = columns.findIndex((c) => c.status === qaId)
      useStore.getState().reorderColumns(qaIdx, 0)

      // Verify the statuses array (used by list view for grouping) reflects the order
      const statuses = useStore.getState().statuses
      const statusIds = statuses.map((s) => s.id)

      // QA should be first, then whatever follows
      expect(statusIds[0]).toBe(qaId)

      // All column statuses should appear in order
      columns = useStore.getState().columns
      const colStatuses = columns.map((c) => c.status)
      for (let i = 0; i < colStatuses.length - 1; i++) {
        expect(statusIds.indexOf(colStatuses[i])).toBeLessThan(
          statusIds.indexOf(colStatuses[i + 1])
        )
      }
    })

    it('full flow with task status update after column move', () => {
      // Create a task and put it in the todo column
      const task = createTestTask({ id: 'flow-task-1', status: 'todo' })
      useStore.setState({
        tasks: { 'flow-task-1': task },
      })
      useStore.getState().addTaskToColumn('flow-task-1', 'col-todo')

      // Create custom status and column
      const customStatusId = useStore.getState().addStatus('Staging', '#10b981')
      let columns = useStore.getState().columns
      const customCol = columns.find((c) => c.status === customStatusId)!

      // Move task to custom column
      useStore.getState().moveTaskToColumn('flow-task-1', 'col-todo', customCol.id, 0)

      // Verify task is in custom column
      columns = useStore.getState().columns
      const updatedCustomCol = columns.find((c) => c.status === customStatusId)!
      expect(updatedCustomCol.taskIds).toContain('flow-task-1')

      // Verify todo column no longer has the task
      const todoCol = columns.find((c) => c.id === 'col-todo')!
      expect(todoCol.taskIds).not.toContain('flow-task-1')

      // Reorder the custom column to first position
      const customIdx = columns.findIndex((c) => c.status === customStatusId)
      useStore.getState().reorderColumns(customIdx, 0)

      // Verify column order
      columns = useStore.getState().columns
      expect(columns[0].status).toBe(customStatusId)
      expect(columns[0].taskIds).toContain('flow-task-1')

      // Verify status sync
      const statuses = useStore.getState().statuses
      expect(statuses[0].id).toBe(customStatusId)
    })
  })

  describe('removeColumn', () => {
    it('removes a column by its ID', () => {
      useStore.getState().removeColumn('col-done')
      const columns = useStore.getState().columns
      expect(columns.map((c) => c.id)).not.toContain('col-done')
      expect(columns).toHaveLength(2)
    })

    it('does nothing when column ID does not exist', () => {
      useStore.getState().removeColumn('col-nonexistent')
      const columns = useStore.getState().columns
      expect(columns).toHaveLength(3)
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

    it('moveTaskToColumn: rolls columns back when the POST fails', async () => {
      useStore.setState({
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: ['task-1'] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      const before = useStore.getState().columns
      failFetch()
      await useStore.getState().moveTaskToColumn('task-1', 'col-todo', 'col-in-progress', 0)
      expect(useStore.getState().columns).toEqual(before)
    })

    it('reorderColumns: rolls columns and statuses back when POST fails', async () => {
      useStore.setState({
        statuses: [...DEFAULT_STATUSES],
        columns: [
          { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
          { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
          { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
        ],
      })
      const previousColumns = useStore.getState().columns
      const previousStatuses = useStore.getState().statuses
      failFetch()
      await useStore.getState().reorderColumns(0, 2)
      expect(useStore.getState().columns).toEqual(previousColumns)
      expect(useStore.getState().statuses).toEqual(previousStatuses)
    })
  })
})
