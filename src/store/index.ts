import { create, type StateCreator } from 'zustand'
import { persist } from 'zustand/middleware'
import { createTaskSlice, type TaskSlice } from './taskSlice'
import { createBoardSlice, type BoardSlice } from './boardSlice'
import { createUISlice, type UISlice } from './uiSlice'

export type AppStore = TaskSlice & BoardSlice & UISlice

export const useStore = create<AppStore>()(
  persist(
    (...a) => ({
      ...createTaskSlice(...a),
      ...(createBoardSlice as StateCreator<AppStore, [], [], BoardSlice>)(...a),
      ...createUISlice(...a),
    }),
    {
      name: 'vibe-todo-store',
      partialize: (state) => ({
        tasks: state.tasks,
        columns: state.columns,
        viewMode: state.viewMode,
        theme: state.theme,
      }),
    }
  )
)
