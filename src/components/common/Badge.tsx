import type { TaskPriority, TaskStatus } from '../../types'
import { PRIORITY_LABELS } from '../../types'

const statusColors: Record<TaskStatus, string> = {
  todo: 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]',
  'in-progress': 'bg-[var(--color-warning)]/20 text-[var(--color-warning)]',
  done: 'bg-[var(--color-success)]/20 text-[var(--color-success)]',
  archived: 'bg-[var(--color-text-muted)]/20 text-[var(--color-text-muted)]',
}

const statusLabels: Record<TaskStatus, string> = {
  todo: 'To Do',
  'in-progress': 'In Progress',
  done: 'Done',
  archived: 'Archived',
}

const priorityColors: Record<TaskPriority, string> = {
  0: 'bg-[var(--color-bg-tertiary)]',
  1: 'bg-blue-500',
  2: 'bg-[var(--color-warning)]',
  3: 'bg-orange-500',
  4: 'bg-[var(--color-danger)]',
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[status]}`}>
      {statusLabels[status]}
    </span>
  )
}

export function PriorityDot({ priority }: { priority: TaskPriority }) {
  if (priority === 0) return null
  return (
    <span
      className={`inline-block h-2.5 w-2.5 rounded-full ${priorityColors[priority]}`}
      title={PRIORITY_LABELS[priority]}
    />
  )
}
