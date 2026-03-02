interface ColumnHeaderProps {
  title: string
  taskCount: number
}

export function ColumnHeader({ title, taskCount }: ColumnHeaderProps) {
  return (
    <div className="flex items-center justify-between px-3 py-2">
      <h3 className="text-sm font-semibold text-[var(--color-text)]">{title}</h3>
      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-bg-tertiary)] px-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
        {taskCount}
      </span>
    </div>
  )
}
