import { create, type StateCreator } from 'zustand'
import { createTaskSlice, type TaskSlice } from './taskSlice'
import { createBoardSlice, type BoardSlice } from './boardSlice'
import { createUISlice, type UISlice } from './uiSlice'
import { createStatusSlice, type StatusSlice } from './statusSlice'

export type AppStore = TaskSlice & BoardSlice & UISlice & StatusSlice

// Persistence is now the responsibility of the Go backend (`/api/state`).
// `persist` was removed in Phase 2 along with `partialize` / `migrate`.
// Hydration runs at app start via `src/lib/hydration.ts`.
export const useStore = create<AppStore>()((...a) => ({
  ...createTaskSlice(...a),
  ...(createBoardSlice as StateCreator<AppStore, [], [], BoardSlice>)(...a),
  ...createUISlice(...a),
  ...(createStatusSlice as StateCreator<AppStore, [], [], StatusSlice>)(...a),
}))
