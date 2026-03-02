import type { StateCreator } from 'zustand'
import type { BoardColumn, ColumnId, TaskId } from '../types'
import { DEFAULT_COLUMNS } from '../lib/constants'

export interface BoardSlice {
  columns: BoardColumn[]
  moveTaskToColumn: (taskId: TaskId, fromColumnId: ColumnId, toColumnId: ColumnId, newIndex: number) => void
  reorderInColumn: (columnId: ColumnId, oldIndex: number, newIndex: number) => void
  reorderColumns: (fromIndex: number, toIndex: number) => void
  addTaskToColumn: (taskId: TaskId, columnId: ColumnId) => void
  removeTaskFromColumns: (taskId: TaskId) => void
  syncColumnsFromTasks: () => void
  removeColumn: (columnId: ColumnId) => void
}

interface BoardExternalDeps {
  tasks: Record<string, { id: string; status: string }>
  reorderStatuses: (ids: string[]) => void
}

export const createBoardSlice: StateCreator<BoardSlice & BoardExternalDeps, [], [], BoardSlice> = (set, get) => ({
  columns: DEFAULT_COLUMNS,

  moveTaskToColumn: (taskId, fromColumnId, toColumnId, newIndex) => {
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
  },

  reorderInColumn: (columnId, oldIndex, newIndex) => {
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
  },

  reorderColumns: (fromIndex, toIndex) => {
    set((state) => {
      const cols = [...state.columns]
      const [moved] = cols.splice(fromIndex, 1)
      cols.splice(toIndex, 0, moved)
      return { columns: cols }
    })
    // Sync status order to match new column order
    const newCols = get().columns
    const statusOrder = newCols.map((c) => c.status)
    get().reorderStatuses(statusOrder)
  },

  addTaskToColumn: (taskId, columnId) => {
    set((state) => {
      const columns = state.columns.map((col) =>
        col.id === columnId ? { ...col, taskIds: [...col.taskIds, taskId] } : col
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

  syncColumnsFromTasks: () => {
    const tasks = get().tasks
    set((state) => {
      const allTaskIds = new Set(Object.keys(tasks))

      const columns = state.columns.map((col) => {
        // Keep only tasks that still exist AND whose status matches this column
        const validIds = col.taskIds.filter(
          (id) => allTaskIds.has(id) && tasks[id].status === col.status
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
  },

  removeColumn: (columnId) => {
    set((state) => ({
      columns: state.columns.filter((col) => col.id !== columnId),
    }))
  },
})
