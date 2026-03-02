import type { StateCreator } from 'zustand'
import { nanoid } from 'nanoid'
import type { Task, TaskId, TaskPriority, StatusId } from '../types'

export interface TaskSlice {
  tasks: Record<TaskId, Task>
  addTask: (title: string, description?: string) => TaskId
  updateTask: (id: TaskId, updates: Partial<Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'startDate' | 'dependsOn'>>) => void
  deleteTask: (id: TaskId) => void
  reorderTask: (id: TaskId, newSortOrder: number) => void
  getTasksByStatus: (status: StatusId) => Task[]
  getDependents: (id: TaskId) => Task[]
}

export const createTaskSlice: StateCreator<TaskSlice, [], [], TaskSlice> = (set, get) => ({
  tasks: {},

  addTask: (title, description = '') => {
    const id = nanoid()
    const now = new Date().toISOString()
    const tasks = get().tasks
    const maxOrder = Object.values(tasks).reduce((max, t) => Math.max(max, t.sortOrder), -1)
    const task: Task = {
      id,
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
    set((state) => ({ tasks: { ...state.tasks, [id]: task } }))
    return id
  },

  updateTask: (id, updates) => {
    set((state) => {
      const existing = state.tasks[id]
      if (!existing) return state
      return {
        tasks: {
          ...state.tasks,
          [id]: { ...existing, ...updates, updatedAt: new Date().toISOString() },
        },
      }
    })
  },

  deleteTask: (id) => {
    set((state) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { [id]: _removed, ...rest } = state.tasks
      // Remove from dependsOn of other tasks
      const cleaned = Object.fromEntries(
        Object.entries(rest).map(([k, t]) => [
          k,
          t.dependsOn.includes(id)
            ? { ...t, dependsOn: t.dependsOn.filter((d) => d !== id) }
            : t,
        ])
      )
      return { tasks: cleaned }
    })
  },

  reorderTask: (id, newSortOrder) => {
    set((state) => {
      const existing = state.tasks[id]
      if (!existing) return state
      return {
        tasks: {
          ...state.tasks,
          [id]: { ...existing, sortOrder: newSortOrder, updatedAt: new Date().toISOString() },
        },
      }
    })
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
