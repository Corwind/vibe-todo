import { Search, Plus } from 'lucide-react'
import { useStore } from '../../store'
import { TASK_STATUSES } from '../../lib/constants'
import { ViewToggle } from './ViewToggle'
import { ThemePicker } from './ThemePicker'
import { ShareButton } from '../share/ShareButton'
import { Button } from '../common/Button'
import type { TaskStatus } from '../../types'

interface HeaderProps {
  onCreateTask: () => void
}

export function Header({ onCreateTask }: HeaderProps) {
  const viewMode = useStore((s) => s.viewMode)
  const setViewMode = useStore((s) => s.setViewMode)
  const filters = useStore((s) => s.filters)
  const setFilter = useStore((s) => s.setFilter)

  return (
    <header className="border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-4 py-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-[var(--color-text)]">Vibe TODO</h1>
          <ViewToggle current={viewMode} onChange={setViewMode} />
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              placeholder="Search tasks..."
              value={filters.search}
              onChange={(e) => setFilter({ search: e.target.value })}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] pl-7 pr-3 py-1.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] w-48"
            />
          </div>
          <select
            value={filters.status}
            onChange={(e) => setFilter({ status: e.target.value as TaskStatus | 'all' })}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5 text-sm text-[var(--color-text)]"
          >
            <option value="all">All statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <ShareButton />
          <ThemePicker />
          <Button onClick={onCreateTask}>
            <Plus size={16} />
            <span className="hidden sm:inline">New Task</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
