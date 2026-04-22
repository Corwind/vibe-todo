import type { StateCreator } from 'zustand'
import type { BoardColumn, ColumnId, StatusDefinition, TaskId } from '../types'
import { DEFAULT_COLUMNS } from '../lib/constants'
import {
  apiMoveTaskToColumn,
  apiReorderTasksInColumn,
  apiReorderColumns,
  apiSyncColumns,
  ApiError,
} from '../lib/api'
import { useToast } from '../hooks/useToast'

export interface BoardSlice {
  columns: BoardColumn[]
  moveTaskToColumn: (
    taskId: TaskId,
    fromColumnId: ColumnId,
    toColumnId: ColumnId,
    newIndex: number,
  ) => Promise<void>
  reorderInColumn: (columnId: ColumnId, oldIndex: number, newIndex: number) => Promise<void>
  reorderColumns: (fromIndex: number, toIndex: number) => Promise<void>
  addTaskToColumn: (taskId: TaskId, columnId: ColumnId) => void
  removeTaskFromColumns: (taskId: TaskId) => void
  syncColumnsFromTasks: () => Promise<void>
  removeColumn: (columnId: ColumnId) => void
}

interface BoardExternalDeps {
  tasks: Record<string, { id: string; status: string }>
  statuses: StatusDefinition[]
}

function reportApiError(err: unknown, fallback: string): void {
  const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : fallback
  useToast.getState().show(msg, 'error')
}

export const createBoardSlice: StateCreator<BoardSlice & BoardExternalDeps, [], [], BoardSlice> = (
  set,
  get,
) => ({
  columns: DEFAULT_COLUMNS,

  moveTaskToColumn: async (taskId, fromColumnId, toColumnId, newIndex) => {
    const previousColumns = get().columns
    set((state) => {
      const columns = state.columns.map((col) => {
        if (col.id === fromColumnId) {
          return { ...col, taskIds: col.taskIds.filter((id) => id !== taskId) }
        }
        if (col.id === toColumnId) {
          const ids = col.taskIds.filter((id) => id !== taskId)
          ids.splice(newIndex, 0, taskId)
          return { ...col, taskIds: ids }
        }
        return col
      })
      return { columns }
    })

    try {
      await apiMoveTaskToColumn(toColumnId, taskId, newIndex)
    } catch (err) {
      set({ columns: previousColumns })
      reportApiError(err, 'Failed to move task')
    }
  },

  reorderInColumn: async (columnId, oldIndex, newIndex) => {
    const previousColumns = get().columns
    set((state) => {
      const columns = state.columns.map((col) => {
        if (col.id !== columnId) return col
        const ids = [...col.taskIds]
        const [moved] = ids.splice(oldIndex, 1)
        ids.splice(newIndex, 0, moved)
        return { ...col, taskIds: ids }
      })
      return { columns }
    })

    try {
      await apiReorderTasksInColumn(columnId, oldIndex, newIndex)
    } catch (err) {
      set({ columns: previousColumns })
      reportApiError(err, 'Failed to reorder tasks')
    }
  },

  reorderColumns: async (fromIndex, toIndex) => {
    const previousColumns = get().columns
    const previousStatuses = get().statuses

    // Optimistic local reorder of columns + matching statuses (to keep the
    // list view's status grouping in lockstep with the board).
    const cols = [...previousColumns]
    const [moved] = cols.splice(fromIndex, 1)
    cols.splice(toIndex, 0, moved)
    const statusOrder = cols.map((c) => c.status)
    const statusMap = new Map(previousStatuses.map((s) => [s.id, s]))
    const reorderedStatuses: StatusDefinition[] = []
    for (const id of statusOrder) {
      const s = statusMap.get(id)
      if (s) reorderedStatuses.push(s)
    }
    for (const s of previousStatuses) {
      if (!statusOrder.includes(s.id)) reorderedStatuses.push(s)
    }
    set({ columns: cols, statuses: reorderedStatuses })

    try {
      await apiReorderColumns(cols.map((c) => c.id))
    } catch (err) {
      set({ columns: previousColumns, statuses: previousStatuses })
      reportApiError(err, 'Failed to reorder columns')
    }
  },

  addTaskToColumn: (taskId, columnId) => {
    set((state) => {
      const columns = state.columns.map((col) =>
        col.id === columnId ? { ...col, taskIds: [...col.taskIds, taskId] } : col,
      )
      return { columns }
    })
  },

  removeTaskFromColumns: (taskId) => {
    set((state) => {
      const columns = state.columns.map((col) => ({
        ...col,
        taskIds: col.taskIds.filter((id) => id !== taskId),
      }))
      return { columns }
    })
  },

  syncColumnsFromTasks: async () => {
    const tasks = get().tasks
    const previousColumns = get().columns
    set((state) => {
      const allTaskIds = new Set(Object.keys(tasks))

      const columns = state.columns.map((col) => {
        // Keep only tasks that still exist AND whose status matches this column
        const validIds = col.taskIds.filter(
          (id) => allTaskIds.has(id) && tasks[id].status === col.status,
        )
        const currentSet = new Set(validIds)
        // Add tasks that belong to this status but aren't in this column yet
        const unassigned = Object.values(tasks)
          .filter((t) => t.status === col.status && !currentSet.has(t.id))
          .map((t) => t.id)
        return { ...col, taskIds: [...validIds, ...unassigned] }
      })
      return { columns }
    })

    try {
      await apiSyncColumns()
    } catch (err) {
      set({ columns: previousColumns })
      reportApiError(err, 'Failed to sync columns')
    }
  },

  removeColumn: (columnId) => {
    set((state) => ({
      columns: state.columns.filter((col) => col.id !== columnId),
    }))
  },
})
