import type { BoardColumn, ThemeName } from '../types'
import { DEFAULT_STATUSES, DEFAULT_STATUS_IDS } from '../store/statusSlice'

export { DEFAULT_STATUSES, DEFAULT_STATUS_IDS }

export const TASK_STATUSES: { value: string; label: string }[] = DEFAULT_STATUSES.map((s) => ({
  value: s.id,
  label: s.label,
}))

export const DEFAULT_COLUMNS: BoardColumn[] = [
  { id: 'col-todo', title: 'To Do', status: 'todo', taskIds: [] },
  { id: 'col-in-progress', title: 'In Progress', status: 'in-progress', taskIds: [] },
  { id: 'col-done', title: 'Done', status: 'done', taskIds: [] },
]

export const THEMES: { value: ThemeName; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'forest', label: 'Forest' },
  { value: 'sunset', label: 'Sunset' },
]
