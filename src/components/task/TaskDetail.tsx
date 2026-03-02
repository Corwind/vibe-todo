import { Calendar, Link2, Trash2, Pencil } from 'lucide-react'
import { format } from 'date-fns'
import { useStore } from '../../store'
import { StatusBadge, PriorityDot } from '../common/Badge'
import { Button } from '../common/Button'
import { PRIORITY_LABELS } from '../../types'
import type { TaskId } from '../../types'

interface TaskDetailProps {
  taskId: TaskId
  onEdit: () => void
  onClose: () => void
}

export function TaskDetail({ taskId, onEdit, onClose }: TaskDetailProps) {
  const tasks = useStore((s) => s.tasks)
  const deleteTask = useStore((s) => s.deleteTask)
  const task = tasks[taskId]

  if (!task) return null

  const handleDelete = () => {
    deleteTask(taskId)
    onClose()
  }

  const deps = task.dependsOn
    .map((id) => tasks[id])
    .filter(Boolean)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2">
        <PriorityDot priority={task.priority} />
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-[var(--color-text)]">{task.title}</h3>
          <div className="mt-1 flex items-center gap-2">
            <StatusBadge status={task.status} />
            <span className="text-xs text-[var(--color-text-muted)]">
              Priority: {PRIORITY_LABELS[task.priority]}
            </span>
          </div>
        </div>
      </div>

      {task.description && (
        <div>
          <h4 className="text-sm font-medium text-[var(--color-text-secondary)]">Description</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--color-text)]">{task.description}</p>
        </div>
      )}

      {task.startDate && (
        <div className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)]">
          <Calendar size={14} />
          Start: {format(new Date(task.startDate + 'T00:00:00'), 'MMMM d, yyyy')}
        </div>
      )}

      {task.dueDate && (
        <div className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)]">
          <Calendar size={14} />
          Due: {format(new Date(task.dueDate + 'T00:00:00'), 'MMMM d, yyyy')}
        </div>
      )}

      {deps.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-[var(--color-text-secondary)]">
            <Link2 size={14} className="mr-1 inline" />
            Depends on
          </h4>
          <ul className="mt-1 space-y-1">
            {deps.map((dep) => (
              <li key={dep.id} className="text-sm text-[var(--color-text)]">
                {dep.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-between border-t border-[var(--color-border)] pt-3">
        <Button variant="danger" onClick={handleDelete}>
          <Trash2 size={14} />
          Delete
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={onEdit}>
            <Pencil size={14} />
            Edit
          </Button>
        </div>
      </div>
    </div>
  )
}
