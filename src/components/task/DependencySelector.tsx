import { useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useStore } from '../../store'
import { hasCyclicDependency } from '../../lib/taskUtils'
import type { TaskId } from '../../types'

interface DependencySelectorProps {
  taskId: TaskId | null
  value: TaskId[]
  onChange: (deps: TaskId[]) => void
}

export function DependencySelector({ taskId, value, onChange }: DependencySelectorProps) {
  const tasks = useStore((s) => s.tasks)

  const options = useMemo(() => {
    return Object.values(tasks)
      .filter((t) => t.id !== taskId)
      .sort((a, b) => a.title.localeCompare(b.title))
  }, [tasks, taskId])

  const cyclicWarnings = useMemo(() => {
    if (!taskId) return new Set<TaskId>()
    const warnings = new Set<TaskId>()
    for (const depId of value) {
      if (hasCyclicDependency(taskId, depId, tasks)) {
        warnings.add(depId)
      }
    }
    return warnings
  }, [taskId, value, tasks])

  const toggleDep = (depId: TaskId) => {
    if (value.includes(depId)) {
      onChange(value.filter((id) => id !== depId))
    } else {
      onChange([...value, depId])
    }
  }

  if (options.length === 0) {
    return (
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-[var(--color-text-secondary)]">Dependencies</label>
        <p className="text-xs text-[var(--color-text-muted)]">No other tasks available</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-[var(--color-text-secondary)]">Dependencies</label>
      <div className="max-h-32 overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1">
        {options.map((task) => {
          const checked = value.includes(task.id)
          const hasCycle = cyclicWarnings.has(task.id)
          return (
            <label
              key={task.id}
              className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-[var(--color-bg-tertiary)] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleDep(task.id)}
                className="rounded"
              />
              <span className="truncate text-[var(--color-text)]">{task.title}</span>
              {checked && hasCycle && (
                <span title="Creates a dependency cycle">
                  <AlertTriangle size={14} className="shrink-0 text-[var(--color-warning)]" />
                </span>
              )}
            </label>
          )
        })}
      </div>
    </div>
  )
}
