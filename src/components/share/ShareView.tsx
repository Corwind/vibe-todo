import { format } from 'date-fns'
import { PRIORITY_LABELS, type Task, type TaskPriority, type TaskStatus } from '../../types'

const STATUS_BADGE: Record<TaskStatus, { label: string; bg: string; color: string }> = {
  'todo': { label: 'To Do', bg: 'var(--color-bg-tertiary)', color: 'var(--color-text-secondary)' },
  'in-progress': { label: 'In Progress', bg: 'var(--color-primary)', color: '#ffffff' },
  'done': { label: 'Done', bg: 'var(--color-success)', color: '#ffffff' },
  'archived': { label: 'Archived', bg: 'var(--color-bg-tertiary)', color: 'var(--color-text-muted)' },
}

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  0: 'var(--color-text-muted)',
  1: 'var(--color-text-secondary)',
  2: 'var(--color-warning)',
  3: 'var(--color-accent)',
  4: 'var(--color-danger)',
}

interface ShareViewProps {
  tasks: Task[]
}

export function ShareView({ tasks }: ShareViewProps) {
  if (tasks.length === 0) {
    return (
      <p className="py-12 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
        No tasks in this shared list.
      </p>
    )
  }

  return (
    <div className="mx-auto max-w-2xl p-4">
      <ul className="flex flex-col gap-2">
        {tasks.map((task) => {
          const badge = STATUS_BADGE[task.status]
          return (
            <li
              key={task.id}
              className="flex items-start gap-3 rounded-lg p-3"
              style={{
                backgroundColor: 'var(--color-bg-secondary)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="text-sm font-medium"
                    style={{ color: 'var(--color-text)' }}
                  >
                    {task.title}
                  </span>
                  <span
                    className="inline-block rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{ backgroundColor: badge.bg, color: badge.color }}
                  >
                    {badge.label}
                  </span>
                  {task.priority > 0 && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: PRIORITY_COLORS[task.priority] }}
                    >
                      {PRIORITY_LABELS[task.priority]}
                    </span>
                  )}
                </div>
                {task.description && (
                  <p
                    className="mt-1 text-xs leading-relaxed"
                    style={{ color: 'var(--color-text-secondary)' }}
                  >
                    {task.description}
                  </p>
                )}
                {task.dueDate && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    Due {format(new Date(task.dueDate), 'MMM d, yyyy')}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
