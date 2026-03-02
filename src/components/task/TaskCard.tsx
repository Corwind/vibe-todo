import { Calendar, Link2 } from 'lucide-react'
import { format, isPast, isToday } from 'date-fns'
import type { Task } from '../../types'
import { PriorityDot, StatusBadge } from '../common/Badge'

interface TaskCardProps {
  task: Task
  onClick: () => void
}

export function TaskCard({ task, onClick }: TaskCardProps) {
  const hasDueDate = task.dueDate !== null
  const dueDate = hasDueDate ? new Date(task.dueDate + 'T00:00:00') : null
  const isOverdue = dueDate !== null && isPast(dueDate) && !isToday(dueDate) && task.status !== 'done'

  return (
    <div
      onClick={onClick}
      className="flex cursor-pointer items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 transition-colors hover:bg-[var(--color-bg-secondary)]"
    >
      <PriorityDot priority={task.priority} />
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-medium text-[var(--color-text)] ${task.status === 'done' ? 'line-through opacity-60' : ''}`}>
          {task.title}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {task.dependsOn.length > 0 && (
          <span className="inline-flex items-center gap-0.5 text-xs text-[var(--color-text-muted)]" title={`${task.dependsOn.length} dependencies`}>
            <Link2 size={12} />
            {task.dependsOn.length}
          </span>
        )}
        {hasDueDate && dueDate && (
          <span
            className={`inline-flex items-center gap-0.5 text-xs ${
              isOverdue ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            <Calendar size={12} />
            {format(dueDate, 'MMM d')}
          </span>
        )}
        <StatusBadge status={task.status} />
      </div>
    </div>
  )
}
