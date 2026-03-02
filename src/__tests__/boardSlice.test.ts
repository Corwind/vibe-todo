import { describe, it, expect, beforeEach } from 'vitest'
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
})
