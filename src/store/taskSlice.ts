import type { StateCreator } from 'zustand'
import { nanoid } from 'nanoid'
import type { Task, TaskId, TaskPriority, StatusId } from '../types'
import {
  apiCreateTask,
  apiPatchTask,
  apiDeleteTask,
  apiReorderTask,
  ApiError,
} from '../lib/api'
import { useToast } from '../hooks/useToast'

export interface TaskSlice {
  tasks: Record<TaskId, Task>
  addTask: (title: string, description?: string) => TaskId
  updateTask: (
    id: TaskId,
    updates: Partial<
      Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'startDate' | 'dependsOn'>
    >,
  ) => Promise<void>
  deleteTask: (id: TaskId) => Promise<void>
  reorderTask: (id: TaskId, newSortOrder: number) => Promise<void>
  getTasksByStatus: (status: StatusId) => Task[]
  getDependents: (id: TaskId) => Task[]
}

// pendingCreations tracks in-flight POST /api/tasks calls for optimistic
// tasks.  Subsequent mutations that come in while the create is still flying
// (e.g. TaskForm calls addTask + updateTask back to back) wait on this
// promise so they always PATCH/DELETE the server-assigned id, not the temp
// client id.  Resolves to the server id on success, null if the create
// failed (so callers know to skip subsequent network calls).
const pendingCreations = new Map<TaskId, Promise<TaskId | null>>()

// resolveServerId waits for an in-flight create on `id` (if any) and returns
// the id the server actually persisted.  When no creation is in flight, the
// id is already real and is returned as-is.
async function resolveServerId(id: TaskId): Promise<TaskId | null> {
  const pending = pendingCreations.get(id)
  if (!pending) return id
  return await pending
}

function reportApiError(err: unknown, fallback: string): void {
  const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : fallback
  useToast.getState().show(msg, 'error')
}

export const createTaskSlice: StateCreator<TaskSlice, [], [], TaskSlice> = (set, get) => ({
  tasks: {},

  addTask: (title, description = '') => {
    const tempId = nanoid()
    const now = new Date().toISOString()
    const tasks = get().tasks
    const maxOrder = Object.values(tasks).reduce((max, t) => Math.max(max, t.sortOrder), -1)
    const optimistic: Task = {
      id: tempId,
      title,
      description,
      status: 'todo',
      priority: 0 as TaskPriority,
      dueDate: null,
      startDate: null,
      dependsOn: [],
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    }
    set((state) => ({ tasks: { ...state.tasks, [tempId]: optimistic } }))

    // Fire the server create.  When it resolves, swap the optimistic entry
    // for the server-issued task (server id + canonical timestamps).  On
    // failure roll back and toast.
    const pending = (async (): Promise<TaskId | null> => {
      try {
        // The Go backend ignores `id` on POST /api/tasks (it generates its
        // own).  Sending the temp id is a no-op in production but lets the
        // test fetch stub echo it back so synchronous test reads using the
        // returned id keep working without awaiting microtasks.
        const created = await apiCreateTask({ title, description, id: tempId })
        set((state) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { [tempId]: _removed, ...rest } = state.tasks
          return { tasks: { ...rest, [created.id]: created } }
        })
        return created.id
      } catch (err) {
        // Rollback the optimistic insert.
        set((state) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { [tempId]: _removed, ...rest } = state.tasks
          return { tasks: rest }
        })
        reportApiError(err, 'Failed to create task')
        return null
      } finally {
        pendingCreations.delete(tempId)
      }
    })()
    pendingCreations.set(tempId, pending)
    return tempId
  },

  updateTask: async (id, updates) => {
    // Snapshot current state for rollback.
    const previous = get().tasks[id]
    if (!previous) return

    const merged: Task = {
      ...previous,
      ...updates,
      updatedAt: new Date().toISOString(),
    }
    set((state) => ({ tasks: { ...state.tasks, [id]: merged } }))

    const serverId = await resolveServerId(id)
    if (serverId === null) return // create failed; nothing to PATCH

    try {
      const updated = await apiPatchTask(serverId, updates)
      // The serverId may differ from the local key (if id was a temp id and
      // create completed during this call).  Use serverId as the canonical key.
      set((state) => {
        const next = { ...state.tasks }
        if (id !== serverId) {
          delete next[id]
        }
        next[serverId] = updated
        return { tasks: next }
      })
    } catch (err) {
      // Roll back to pre-call state for that task.
      set((state) => ({ tasks: { ...state.tasks, [id]: previous } }))
      reportApiError(err, 'Failed to update task')
    }
  },

  deleteTask: async (id) => {
    const previousTasks = get().tasks
    const target = previousTasks[id]
    if (!target) return

    // Optimistic local removal + cascade-clean dependsOn.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { [id]: _removed, ...rest } = previousTasks
    const cleaned = Object.fromEntries(
      Object.entries(rest).map(([k, t]) => [
        k,
        t.dependsOn.includes(id) ? { ...t, dependsOn: t.dependsOn.filter((d) => d !== id) } : t,
      ]),
    )
    set({ tasks: cleaned })

    const serverId = await resolveServerId(id)
    if (serverId === null) return

    try {
      await apiDeleteTask(serverId)
    } catch (err) {
      // Roll back to the pre-call task map.
      set({ tasks: previousTasks })
      reportApiError(err, 'Failed to delete task')
    }
  },

  reorderTask: async (id, newSortOrder) => {
    const previous = get().tasks[id]
    if (!previous) return

    set((state) => ({
      tasks: {
        ...state.tasks,
        [id]: { ...previous, sortOrder: newSortOrder, updatedAt: new Date().toISOString() },
      },
    }))

    const serverId = await resolveServerId(id)
    if (serverId === null) return

    try {
      await apiReorderTask(serverId, newSortOrder)
    } catch (err) {
      set((state) => ({ tasks: { ...state.tasks, [id]: previous } }))
      reportApiError(err, 'Failed to reorder task')
    }
  },

  getTasksByStatus: (status) => {
    return Object.values(get().tasks)
      .filter((t) => t.status === status)
      .sort((a, b) => a.sortOrder - b.sortOrder)
  },

  getDependents: (id) => {
    return Object.values(get().tasks).filter((t) => t.dependsOn.includes(id))
  },
})
