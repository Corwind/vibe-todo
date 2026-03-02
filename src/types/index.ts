export type TaskId = string
export type ColumnId = string
export type StatusId = string

export type TaskStatus = string

export type TaskPriority = 0 | 1 | 2 | 3 | 4

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  0: 'None',
  1: 'Low',
  2: 'Medium',
  3: 'High',
  4: 'Urgent',
}

export interface StatusDefinition {
  id: StatusId
  label: string
  color: string
  isDefault?: boolean
}

export interface Task {
  id: TaskId
  title: string
  description: string
  status: StatusId
  priority: TaskPriority
  dueDate: string | null
  startDate: string | null
  dependsOn: TaskId[]
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface BoardColumn {
  id: ColumnId
  title: string
  status: StatusId
  taskIds: TaskId[]
}

export type ViewMode = 'list' | 'board' | 'timeline'

export type ThemeName = 'light' | 'dark' | 'ocean' | 'forest' | 'sunset'

export interface SharePayload {
  v: 1 | 2
  tasks: ShareTask[]
  statuses?: ShareStatus[]
  viewMode?: ViewMode
  theme?: ThemeName
  columns?: ShareColumn[]
}

export interface ShareTask {
  i: string
  t: string
  d: string
  s: StatusId
  p: TaskPriority
  dd: string | null
  sd: string | null
  dep: string[]
  o: number
  c?: string
}

export interface ShareStatus {
  id: string
  l: string
  c: string
  d?: boolean
}

export interface ShareColumn {
  id: string
  t: string
  s: string
  ti: string[]
}
