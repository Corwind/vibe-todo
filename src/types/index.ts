export type TaskId = string
export type ColumnId = string

export type TaskStatus = 'todo' | 'in-progress' | 'done' | 'archived'

export type TaskPriority = 0 | 1 | 2 | 3 | 4

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  0: 'None',
  1: 'Low',
  2: 'Medium',
  3: 'High',
  4: 'Urgent',
}

export interface Task {
  id: TaskId
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  dueDate: string | null
  dependsOn: TaskId[]
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface BoardColumn {
  id: ColumnId
  title: string
  status: TaskStatus
  taskIds: TaskId[]
}

export type ViewMode = 'list' | 'board' | 'timeline'

export type ThemeName = 'light' | 'dark' | 'ocean' | 'forest' | 'sunset'

export interface SharePayload {
  v: 1
  tasks: ShareTask[]
}

export interface ShareTask {
  i: string
  t: string
  d: string
  s: TaskStatus
  p: TaskPriority
  dd: string | null
  dep: string[]
  o: number
}
