import { useState, useEffect } from 'react'
import { useStore } from '../../store'
import { TASK_STATUSES } from '../../lib/constants'
import { Button } from '../common/Button'
import { DatePicker } from '../common/DatePicker'
import { PrioritySelect } from '../common/PrioritySelect'
import { DependencySelector } from './DependencySelector'
import type { TaskId, TaskPriority, TaskStatus } from '../../types'

interface TaskFormProps {
  taskId: TaskId | null
  onClose: () => void
}

export function TaskForm({ taskId, onClose }: TaskFormProps) {
  const tasks = useStore((s) => s.tasks)
  const addTask = useStore((s) => s.addTask)
  const updateTask = useStore((s) => s.updateTask)
  const existing = taskId ? tasks[taskId] : null

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<TaskStatus>('todo')
  const [priority, setPriority] = useState<TaskPriority>(0)
  const [dueDate, setDueDate] = useState<string | null>(null)
  const [dependsOn, setDependsOn] = useState<TaskId[]>([])

  useEffect(() => {
    if (existing) {
      setTitle(existing.title)
      setDescription(existing.description)
      setStatus(existing.status)
      setPriority(existing.priority)
      setDueDate(existing.dueDate)
      setDependsOn(existing.dependsOn)
    }
  }, [existing])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    if (existing) {
      updateTask(existing.id, { title: title.trim(), description, status, priority, dueDate, dependsOn })
    } else {
      const id = addTask(title.trim(), description)
      updateTask(id, { status, priority, dueDate, dependsOn })
    }
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-[var(--color-text-secondary)]">Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Task title..."
          autoFocus
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-[var(--color-text-secondary)]">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add details..."
          rows={3}
          className="resize-none rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-[var(--color-text-secondary)]">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2 py-1.5 text-sm text-[var(--color-text)]"
          >
            {TASK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>

        <PrioritySelect value={priority} onChange={setPriority} label="Priority" />
      </div>

      <DatePicker value={dueDate} onChange={setDueDate} label="Due Date" />

      <DependencySelector taskId={taskId} value={dependsOn} onChange={setDependsOn} />

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!title.trim()}>
          {existing ? 'Save Changes' : 'Create Task'}
        </Button>
      </div>
    </form>
  )
}
