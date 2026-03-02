import type { StateCreator } from 'zustand'
import type { TaskId, TaskStatus, ThemeName, ViewMode } from '../types'

export interface FilterState {
  status: TaskStatus | 'all'
  search: string
}

export interface UISlice {
  viewMode: ViewMode
  theme: ThemeName
  editingTaskId: TaskId | null
  filters: FilterState
  setViewMode: (mode: ViewMode) => void
  setTheme: (theme: ThemeName) => void
  setEditingTask: (id: TaskId | null) => void
  setFilter: (updates: Partial<FilterState>) => void
}

export const createUISlice: StateCreator<UISlice, [], [], UISlice> = (set) => ({
  viewMode: 'list',
  theme: 'light',
  editingTaskId: null,
  filters: { status: 'all', search: '' },

  setViewMode: (mode) => set({ viewMode: mode }),
  setTheme: (theme) => set({ theme }),
  setEditingTask: (id) => set({ editingTaskId: id }),
  setFilter: (updates) =>
    set((state) => ({ filters: { ...state.filters, ...updates } })),
})
