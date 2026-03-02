import { List, LayoutGrid, GanttChart } from 'lucide-react'
import type { ViewMode } from '../../types'

interface ViewToggleProps {
  current: ViewMode
  onChange: (mode: ViewMode) => void
}

const views: { mode: ViewMode; icon: typeof List; label: string }[] = [
  { mode: 'list', icon: List, label: 'List' },
  { mode: 'board', icon: LayoutGrid, label: 'Board' },
  { mode: 'timeline', icon: GanttChart, label: 'Timeline' },
]

export function ViewToggle({ current, onChange }: ViewToggleProps) {
  return (
    <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
      {views.map(({ mode, icon: Icon, label }) => (
        <button
          key={mode}
          onClick={() => onChange(mode)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
            current === mode
              ? 'bg-[var(--color-primary)] text-white'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]'
          } ${mode === 'list' ? 'rounded-l-lg' : ''} ${mode === 'timeline' ? 'rounded-r-lg' : ''}`}
          title={label}
        >
          <Icon size={16} />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  )
}
