import type { StateCreator } from 'zustand'
import type { TaskId, StatusId, ThemeName, ViewMode } from '../types'
import { apiPatchSettings, ApiError } from '../lib/api'
import { useToast } from '../hooks/useToast'

export interface FilterState {
  status: StatusId | 'all'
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

function reportApiError(err: unknown, fallback: string): void {
  const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : fallback
  useToast.getState().show(msg, 'error')
}

// Mirrors the pre-paint cache key read by the inline script in index.html.
// Kept in sync on setTheme and on hydration so the next reload paints the
// right background before React mounts.
function cacheThemeForNextPaint(theme: string): void {
  try {
    localStorage.setItem('vibe-todo-theme', theme)
  } catch {
    // Storage disabled; nothing else breaks.
  }
}

export const createUISlice: StateCreator<UISlice, [], [], UISlice> = (set, get) => ({
  viewMode: 'list',
  theme: 'light',
  editingTaskId: null,
  filters: { status: 'all', search: '' },

  setViewMode: (mode) => {
    const previous = get().viewMode
    set({ viewMode: mode })
    void (async () => {
      try {
        await apiPatchSettings({ viewMode: mode })
      } catch (err) {
        set({ viewMode: previous })
        reportApiError(err, 'Failed to update view mode')
      }
    })()
  },

  setTheme: (theme) => {
    const previous = get().theme
    set({ theme })
    cacheThemeForNextPaint(theme)
    void (async () => {
      try {
        await apiPatchSettings({ theme })
      } catch (err) {
        set({ theme: previous })
        cacheThemeForNextPaint(previous)
        reportApiError(err, 'Failed to update theme')
      }
    })()
  },

  setEditingTask: (id) => set({ editingTaskId: id }),
  setFilter: (updates) => set((state) => ({ filters: { ...state.filters, ...updates } })),
})
