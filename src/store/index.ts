import { create, type StateCreator } from 'zustand'
import { persist } from 'zustand/middleware'
import { createTaskSlice, type TaskSlice } from './taskSlice'
import { createBoardSlice, type BoardSlice } from './boardSlice'
import { createUISlice, type UISlice } from './uiSlice'
import { createStatusSlice, type StatusSlice, DEFAULT_STATUSES } from './statusSlice'

export type AppStore = TaskSlice & BoardSlice & UISlice & StatusSlice

export const useStore = create<AppStore>()(
  persist(
    (...a) => ({
      ...createTaskSlice(...a),
      ...(createBoardSlice as StateCreator<AppStore, [], [], BoardSlice>)(...a),
      ...createUISlice(...a),
      ...(createStatusSlice as StateCreator<AppStore, [], [], StatusSlice>)(...a),
    }),
    {
      name: 'vibe-todo-store',
      version: 2,
      partialize: (state) => ({
        tasks: state.tasks,
        columns: state.columns,
        viewMode: state.viewMode,
        theme: state.theme,
        statuses: state.statuses,
      }),
      migrate: (persisted, version) => {
        const state = persisted as Record<string, unknown>
        if (version < 2) {
          // v1 → v2: add statuses if missing, add startDate to tasks
          if (!state.statuses) {
            state.statuses = DEFAULT_STATUSES
          }
          // Add startDate to existing tasks
          if (state.tasks && typeof state.tasks === 'object') {
            const tasks = state.tasks as Record<string, Record<string, unknown>>
            for (const task of Object.values(tasks)) {
              if (task.startDate === undefined) {
                task.startDate = null
              }
            }
          }
        }
        return state as unknown as AppStore
      },
    }
  )
)
