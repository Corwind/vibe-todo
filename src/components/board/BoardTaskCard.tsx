import { format, isPast, isToday } from 'date-fns'
import type { Task, TaskPriority } from '../../types'

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  0: 'transparent',
  1: 'var(--color-text-muted)',
  2: 'var(--color-warning)',
  3: 'var(--color-accent)',
  4: 'var(--color-danger)',
}

interface BoardTaskCardProps {
  task: Task
  isDragging?: boolean
  onClick?: () => void
}

export function BoardTaskCard({ task, isDragging, onClick }: BoardTaskCardProps) {
  const dueDateLabel = task.dueDate ? formatDueDate(task.dueDate) : null
  const isOverdue = task.dueDate ? isPast(new Date(task.dueDate)) && !isToday(new Date(task.dueDate)) : false

  return (
    <div
      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 shadow-sm"
      style={{
        opacity: isDragging ? 0.5 : 1,
        cursor: onClick ? 'pointer' : 'default',
      }}
      onClick={onClick}
    >
      <div className="flex items-start gap-2 min-w-0">
        {task.priority > 0 && (
          <span
            className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: PRIORITY_COLORS[task.priority] }}
          />
        )}
        <span className="text-sm leading-snug break-words min-w-0 text-[var(--color-text)]">{task.title}</span>
      </div>
      {dueDateLabel && (
        <div className="mt-1.5 pl-[18px]">
          <span
            className="text-xs"
            style={{ color: isOverdue ? 'var(--color-danger)' : 'var(--color-text-muted)' }}
          >
            {dueDateLabel}
          </span>
        </div>
      )}
    </div>
  )
}

function formatDueDate(dateStr: string): string {
  const date = new Date(dateStr)
  if (isToday(date)) return 'Today'
  return format(date, 'MMM d')
}
