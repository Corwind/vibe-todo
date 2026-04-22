import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useStore } from '../store'

describe('taskSlice', () => {
  beforeEach(() => {
    useStore.setState({ tasks: {} })
  })

  describe('addTask', () => {
    it('creates a task with default values', () => {
      const id = useStore.getState().addTask('Test task')
      const task = useStore.getState().tasks[id]

      expect(task).toBeDefined()
      expect(task.title).toBe('Test task')
      expect(task.description).toBe('')
      expect(task.status).toBe('todo')
      expect(task.priority).toBe(0)
      expect(task.dueDate).toBeNull()
      expect(task.startDate).toBeNull()
      expect(task.dependsOn).toEqual([])
    })

    it('creates a task with description', () => {
      const id = useStore.getState().addTask('Test task', 'A description')
      const task = useStore.getState().tasks[id]

      expect(task.description).toBe('A description')
    })

    it('assigns incrementing sort orders', () => {
      const id1 = useStore.getState().addTask('First')
      const id2 = useStore.getState().addTask('Second')
      const tasks = useStore.getState().tasks

      expect(tasks[id2].sortOrder).toBeGreaterThan(tasks[id1].sortOrder)
    })

    it('returns unique IDs', () => {
      const id1 = useStore.getState().addTask('One')
      const id2 = useStore.getState().addTask('Two')
      expect(id1).not.toBe(id2)
    })
  })

  describe('updateTask', () => {
    it('updates task title', () => {
      const id = useStore.getState().addTask('Original')
      useStore.getState().updateTask(id, { title: 'Updated' })
      expect(useStore.getState().tasks[id].title).toBe('Updated')
    })

    it('updates task status', () => {
      const id = useStore.getState().addTask('Task')
      useStore.getState().updateTask(id, { status: 'in-progress' })
      expect(useStore.getState().tasks[id].status).toBe('in-progress')
    })

    it('updates task priority', () => {
      const id = useStore.getState().addTask('Task')
      useStore.getState().updateTask(id, { priority: 3 })
      expect(useStore.getState().tasks[id].priority).toBe(3)
    })

    it('updates task dueDate', () => {
      const id = useStore.getState().addTask('Task')
      useStore.getState().updateTask(id, { dueDate: '2024-12-31' })
      expect(useStore.getState().tasks[id].dueDate).toBe('2024-12-31')
    })

    it('updates task startDate', () => {
      const id = useStore.getState().addTask('Task')
      useStore.getState().updateTask(id, { startDate: '2024-12-01' })
      expect(useStore.getState().tasks[id].startDate).toBe('2024-12-01')
    })

    it('updates task dependencies', () => {
      const id1 = useStore.getState().addTask('Task 1')
      const id2 = useStore.getState().addTask('Task 2')
      useStore.getState().updateTask(id2, { dependsOn: [id1] })
      expect(useStore.getState().tasks[id2].dependsOn).toEqual([id1])
    })

    it('updates the updatedAt timestamp', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2024-01-01T00:00:00Z'))
      const id = useStore.getState().addTask('Task')
      vi.setSystemTime(new Date('2024-01-01T00:01:00Z'))
      useStore.getState().updateTask(id, { title: 'Changed' })
      const after = useStore.getState().tasks[id].updatedAt
      expect(after).toBe('2024-01-01T00:01:00.000Z')
      vi.useRealTimers()
    })

    it('does nothing for non-existent task', () => {
      const before = { ...useStore.getState().tasks }
      useStore.getState().updateTask('nonexistent', { title: 'Nope' })
      expect(useStore.getState().tasks).toEqual(before)
    })
  })

  describe('deleteTask', () => {
    it('removes the task', () => {
      const id = useStore.getState().addTask('Task')
      useStore.getState().deleteTask(id)
      expect(useStore.getState().tasks[id]).toBeUndefined()
    })

    it('removes task from dependsOn of other tasks', () => {
      const id1 = useStore.getState().addTask('Dep')
      const id2 = useStore.getState().addTask('Dependent')
      useStore.getState().updateTask(id2, { dependsOn: [id1] })

      useStore.getState().deleteTask(id1)
      expect(useStore.getState().tasks[id2].dependsOn).toEqual([])
    })

    it('handles deleting non-existent task gracefully', () => {
      const id = useStore.getState().addTask('Task')
      useStore.getState().deleteTask('nonexistent')
      expect(useStore.getState().tasks[id]).toBeDefined()
    })
  })

  describe('reorderTask', () => {
    it('updates the sort order', () => {
      const id = useStore.getState().addTask('Task')
      useStore.getState().reorderTask(id, 42)
      expect(useStore.getState().tasks[id].sortOrder).toBe(42)
    })

    it('does nothing for non-existent task', () => {
      const before = { ...useStore.getState().tasks }
      useStore.getState().reorderTask('nonexistent', 10)
      expect(useStore.getState().tasks).toEqual(before)
    })
  })

  describe('getTasksByStatus', () => {
    it('returns tasks filtered by status', () => {
      const id1 = useStore.getState().addTask('Todo')
      useStore.getState().addTask('Also Todo')
      const id3 = useStore.getState().addTask('Done')
      useStore.getState().updateTask(id3, { status: 'done' })

      const todoTasks = useStore.getState().getTasksByStatus('todo')
      expect(todoTasks).toHaveLength(2)
      expect(todoTasks.some((t) => t.id === id1)).toBe(true)
    })

    it('returns tasks sorted by sortOrder', () => {
      const id1 = useStore.getState().addTask('A')
      const id2 = useStore.getState().addTask('B')
      useStore.getState().reorderTask(id2, -1) // Move B before A

      const tasks = useStore.getState().getTasksByStatus('todo')
      expect(tasks[0].id).toBe(id2)
      expect(tasks[1].id).toBe(id1)
    })

    it('returns empty array for status with no tasks', () => {
      useStore.getState().addTask('Todo')
      expect(useStore.getState().getTasksByStatus('archived')).toEqual([])
    })
  })

  describe('getDependents', () => {
    it('returns tasks that depend on the given task', () => {
      const id1 = useStore.getState().addTask('Base')
      const id2 = useStore.getState().addTask('Dependent')
      useStore.getState().updateTask(id2, { dependsOn: [id1] })

      const deps = useStore.getState().getDependents(id1)
      expect(deps).toHaveLength(1)
      expect(deps[0].id).toBe(id2)
    })

    it('returns empty array when no dependents exist', () => {
      const id = useStore.getState().addTask('Lonely')
      expect(useStore.getState().getDependents(id)).toEqual([])
    })
  })

  // Optimistic-update + rollback path.  We mock fetch to reject so the
  // background API call fails; the slice must roll the store back to the
  // pre-call snapshot.
  describe('API failure rollback', () => {
    function failFetch() {
      globalThis.fetch = vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: 'internal_error', message: 'boom' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as unknown as typeof fetch
    }

    it('addTask: rolls the optimistic insert back when the POST fails', async () => {
      failFetch()
      const id = useStore.getState().addTask('Task')
      // Optimistic state holds the task immediately.
      expect(useStore.getState().tasks[id]).toBeDefined()
      // Wait microtasks so the rejected POST resolves.
      await new Promise((r) => setTimeout(r, 0))
      expect(useStore.getState().tasks[id]).toBeUndefined()
    })

    it('updateTask: rolls back to the previous task value when PATCH fails', async () => {
      // Successful create first (the default test setup mock will satisfy POST).
      const id = useStore.getState().addTask('Original')
      // Drain microtasks so the POST resolves and id is server-assigned.
      await new Promise((r) => setTimeout(r, 0))
      const before = useStore.getState().tasks[id]
      expect(before).toBeDefined()

      failFetch()
      await useStore.getState().updateTask(id, { title: 'Should revert' })
      expect(useStore.getState().tasks[id].title).toBe(before.title)
    })

    it('deleteTask: restores the task when DELETE fails', async () => {
      const id = useStore.getState().addTask('Doomed')
      await new Promise((r) => setTimeout(r, 0))
      const before = useStore.getState().tasks[id]
      expect(before).toBeDefined()

      failFetch()
      await useStore.getState().deleteTask(id)
      expect(useStore.getState().tasks[id]).toBeDefined()
      expect(useStore.getState().tasks[id].title).toBe(before.title)
    })
  })
})
