import type { BoardColumn, TaskStatus, ThemeName } from '../types'

export const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'todo', label: 'To Do' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'done', label: 'Done' },
  { value: 'archived', label: 'Archived' },
]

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
