import { X, GripVertical } from 'lucide-react'

interface ColumnHeaderProps {
  title: string
  taskCount: number
  color: string
  isDefault?: boolean
  onDelete?: () => void
  dragHandleProps?: Record<string, unknown>
}

export function ColumnHeader({ title, taskCount, color, isDefault, onDelete, dragHandleProps }: ColumnHeaderProps) {
  return (
    <div>
      <div
        className="h-[3px] rounded-t-xl"
        style={{ backgroundColor: color }}
      />
      <div className="group flex items-center justify-between px-3 py-2 cursor-grab active:cursor-grabbing" {...dragHandleProps}>
        <div className="flex items-center gap-1">
          <GripVertical
            size={14}
            className="shrink-0 text-[var(--color-text-muted)] opacity-0 transition-opacity group-hover:opacity-100 cursor-grab"
          />
          <h3 className="text-sm font-semibold text-[var(--color-text)]">{title}</h3>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-bg-tertiary)] px-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
            {taskCount}
          </span>
          {!isDefault && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Delete column"
              className="flex h-5 w-5 items-center justify-center rounded text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
