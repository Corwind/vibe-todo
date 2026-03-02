import type { TaskPriority } from '../../types'
import { PRIORITY_LABELS } from '../../types'

interface PrioritySelectProps {
  value: TaskPriority
  onChange: (priority: TaskPriority) => void
  label?: string
}

const priorityIndicatorColors: Record<TaskPriority, string> = {
  0: 'bg-[var(--color-text-muted)]',
  1: 'bg-blue-500',
  2: 'bg-[var(--color-warning)]',
  3: 'bg-orange-500',
  4: 'bg-[var(--color-danger)]',
}

export function PrioritySelect({ value, onChange, label }: PrioritySelectProps) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</label>
      )}
      <div className="flex items-center gap-2">
        <span className={`h-3 w-3 rounded-full ${priorityIndicatorColors[value]}`} />
        <select
          value={value}
          onChange={(e) => onChange(Number(e.target.value) as TaskPriority)}
          className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2 py-1.5 text-sm text-[var(--color-text)]"
        >
          {([0, 1, 2, 3, 4] as TaskPriority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
