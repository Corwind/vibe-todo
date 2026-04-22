import type { StateCreator } from 'zustand'
import { nanoid } from 'nanoid'
import type { BoardColumn, StatusDefinition, StatusId, Task } from '../types'
import {
  apiCreateStatus,
  apiUpdateStatus,
  apiDeleteStatus,
  apiReorderStatuses,
  ApiError,
} from '../lib/api'
import { useToast } from '../hooks/useToast'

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
  updateStatus: (
    id: StatusId,
    updates: Partial<Pick<StatusDefinition, 'label' | 'color'>>,
  ) => Promise<void>
  removeStatus: (id: StatusId) => Promise<void>
  reorderStatuses: (ids: StatusId[]) => Promise<void>
}

interface StatusExternalDeps {
  tasks: Record<string, Task>
  columns: BoardColumn[]
  updateTask: (id: string, updates: { status: string }) => void | Promise<void>
  removeTaskFromColumns: (taskId: string) => void
}

// Pending status creations: maps the optimistic client id to a promise that
// resolves with the server-assigned status id (or null on failure).  Used by
// updateStatus / removeStatus / reorderStatuses to wait for the server id
// before issuing the matching API call.
const pendingStatusCreations = new Map<StatusId, Promise<StatusId | null>>()

async function resolveServerStatusId(id: StatusId): Promise<StatusId | null> {
  const pending = pendingStatusCreations.get(id)
  if (!pending) return id
  return await pending
}

function reportApiError(err: unknown, fallback: string): void {
  const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : fallback
  useToast.getState().show(msg, 'error')
}

export const createStatusSlice: StateCreator<StatusSlice & StatusExternalDeps, [], [], StatusSlice> = (
  set,
  get,
) => ({
  statuses: DEFAULT_STATUSES,

  addStatus: (label, color) => {
    const tempStatusId = 'status-' + nanoid()
    const tempColumnId = 'col-' + nanoid()
    const optimisticStatus: StatusDefinition = { id: tempStatusId, label, color }
    const optimisticColumn: BoardColumn = {
      id: tempColumnId,
      title: label,
      status: tempStatusId,
      taskIds: [],
    }
    set((state) => ({
      statuses: [...state.statuses, optimisticStatus],
      columns: [...state.columns, optimisticColumn],
    }))

    const statusPromise: Promise<StatusId | null> = (async () => {
      try {
        const res = await apiCreateStatus(label, color)
        if (!res || !res.status || !res.column) {
          // Malformed server response: treat as failure so we don't poison
          // the store with undefined entries.
          throw new ApiError('internal_error', 'malformed createStatus response', 500)
        }
        // Re-key the optimistic status + column under the server ids so
        // subsequent mutations PATCH/DELETE the right records server-side.
        set((state) => ({
          statuses: state.statuses.map((s) => (s.id === tempStatusId ? res.status : s)),
          columns: state.columns.map((c) => (c.id === tempColumnId ? res.column : c)),
        }))
        return res.status.id
      } catch (err) {
        // Rollback both optimistic insertions.  Guard against state that
        // was reset (e.g. by a test's beforeEach) to avoid a noisy
        // "Cannot read .id of undefined" when the callback runs late.
        set((state) => ({
          statuses: (state.statuses ?? []).filter((s) => s && s.id !== tempStatusId),
          columns: (state.columns ?? []).filter((c) => c && c.id !== tempColumnId),
        }))
        reportApiError(err, 'Failed to create status')
        return null
      } finally {
        pendingStatusCreations.delete(tempStatusId)
      }
    })()
    pendingStatusCreations.set(tempStatusId, statusPromise)
    return tempStatusId
  },

  updateStatus: async (id, updates) => {
    const previous = get().statuses.find((s) => s.id === id)
    if (!previous) return

    set((state) => ({
      statuses: state.statuses.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    }))

    const serverId = await resolveServerStatusId(id)
    if (serverId === null) return

    try {
      await apiUpdateStatus(serverId, updates)
    } catch (err) {
      set((state) => ({
        statuses: state.statuses.map((s) => (s.id === id ? previous : s)),
      }))
      reportApiError(err, 'Failed to update status')
    }
  },

  removeStatus: async (id) => {
    const state = get()
    const status = state.statuses.find((s) => s.id === id)
    if (!status || status.isDefault) return

    const previousStatuses = state.statuses
    const previousColumns = state.columns
    const previousTasks = state.tasks

    // Optimistic local: reassign tasks that had this status to 'todo';
    // remove the status and its column.
    const reassignedTasks: Record<string, Task> = {}
    for (const [k, t] of Object.entries(previousTasks)) {
      reassignedTasks[k] = t.status === id ? { ...t, status: 'todo' } : t
    }
    set({
      statuses: previousStatuses.filter((s) => s.id !== id),
      columns: previousColumns.filter((c) => c.status !== id),
      tasks: reassignedTasks,
    })

    const serverId = await resolveServerStatusId(id)
    if (serverId === null) return

    try {
      await apiDeleteStatus(serverId)
    } catch (err) {
      set({ statuses: previousStatuses, columns: previousColumns, tasks: previousTasks })
      reportApiError(err, 'Failed to delete status')
    }
  },

  reorderStatuses: async (ids) => {
    const previousStatuses = get().statuses
    const statusMap = new Map(previousStatuses.map((s) => [s.id, s]))
    const reordered: StatusDefinition[] = []
    for (const id of ids) {
      const status = statusMap.get(id)
      if (status) reordered.push(status)
    }
    for (const status of previousStatuses) {
      if (!ids.includes(status.id)) reordered.push(status)
    }
    set({ statuses: reordered })

    // Translate any temp status ids in `ids` to server ids before the call.
    const resolved: StatusId[] = []
    for (const id of ids) {
      const sid = await resolveServerStatusId(id)
      if (sid !== null) resolved.push(sid)
    }
    if (resolved.length === 0) return

    try {
      await apiReorderStatuses(resolved)
    } catch (err) {
      set({ statuses: previousStatuses })
      reportApiError(err, 'Failed to reorder statuses')
    }
  },
})
