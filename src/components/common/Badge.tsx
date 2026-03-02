import type { TaskPriority, StatusId } from '../../types'
import { PRIORITY_LABELS } from '../../types'
import { useStore } from '../../store'

const priorityColors: Record<TaskPriority, string> = {
  0: 'bg-[var(--color-bg-tertiary)]',
  1: 'bg-blue-500',
  2: 'bg-[var(--color-warning)]',
  3: 'bg-orange-500',
  4: 'bg-[var(--color-danger)]',
}

export function StatusBadge({ status }: { status: StatusId }) {
  const statuses = useStore((s) => s.statuses)
  const statusDef = statuses.find((s) => s.id === status)
  const color = statusDef?.color ?? '#d1d5db'
  const label = statusDef?.label ?? status

  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ backgroundColor: color + '33', color }}
    >
      {label}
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
