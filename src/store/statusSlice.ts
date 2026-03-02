import type { StateCreator } from 'zustand'
import { nanoid } from 'nanoid'
import type { StatusDefinition, StatusId } from '../types'

export const DEFAULT_STATUSES: StatusDefinition[] = [
  { id: 'todo', label: 'To Do', color: '#94a3b8', isDefault: true },
  { id: 'in-progress', label: 'In Progress', color: '#fbbf24', isDefault: true },
  { id: 'done', label: 'Done', color: '#4ade80', isDefault: true },
  { id: 'archived', label: 'Archived', color: '#d1d5db', isDefault: true },
]

export const DEFAULT_STATUS_IDS: StatusId[] = ['todo', 'in-progress', 'done', 'archived']

export interface StatusSlice {
  statuses: StatusDefinition[]
  addStatus: (label: string, color: string) => StatusId
  updateStatus: (id: StatusId, updates: Partial<Pick<StatusDefinition, 'label' | 'color'>>) => void
  removeStatus: (id: StatusId) => void
  reorderStatuses: (ids: StatusId[]) => void
}

interface StatusExternalDeps {
  tasks: Record<string, { id: string; status: string }>
  updateTask: (id: string, updates: { status: string }) => void
  removeTaskFromColumns: (taskId: string) => void
  columns: { id: string; title: string; status: string; taskIds: string[] }[]
}

export const createStatusSlice: StateCreator<StatusSlice & StatusExternalDeps, [], [], StatusSlice> = (set, get) => ({
  statuses: DEFAULT_STATUSES,

  addStatus: (label, color) => {
    const id = 'status-' + nanoid()
    const status: StatusDefinition = { id, label, color }
    set((state) => ({ statuses: [...state.statuses, status] }))
    // Auto-add a board column for this new status
    set((state) => ({
      columns: [
        ...state.columns,
        { id: 'col-' + nanoid(), title: label, status: id, taskIds: [] },
      ],
    }))
    return id
  },

  updateStatus: (id, updates) => {
    set((state) => ({
      statuses: state.statuses.map((s) =>
        s.id === id ? { ...s, ...updates } : s
      ),
    }))
  },

  removeStatus: (id) => {
    const state = get()
    const status = state.statuses.find((s) => s.id === id)
    if (!status || status.isDefault) return

    // Reassign tasks with this status to 'todo'
    const tasksToReassign = Object.values(state.tasks).filter((t) => t.status === id)
    for (const task of tasksToReassign) {
      state.updateTask(task.id, { status: 'todo' })
    }

    // Remove the board column for this status
    set((state) => ({
      statuses: state.statuses.filter((s) => s.id !== id),
      columns: state.columns.filter((c) => c.status !== id),
    }))
  },

  reorderStatuses: (ids) => {
    set((state) => {
      const statusMap = new Map(state.statuses.map((s) => [s.id, s]))
      const reordered: StatusDefinition[] = []
      for (const id of ids) {
        const status = statusMap.get(id)
        if (status) reordered.push(status)
      }
      // Append any statuses not in the ids list
      for (const status of state.statuses) {
        if (!ids.includes(status.id)) reordered.push(status)
      }
      return { statuses: reordered }
    })
  },
})
