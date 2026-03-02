import { useRef } from 'react'
import { Search, Plus, Download, Upload } from 'lucide-react'
import { useStore } from '../../store'
import { ViewToggle } from './ViewToggle'
import { ThemePicker } from './ThemePicker'
import { ShareButton } from '../share/ShareButton'
import { Button } from '../common/Button'
import { exportToJson, importFromJson } from '../../lib/exportImport'
import type { StatusId } from '../../types'

interface HeaderProps {
  onCreateTask: () => void
}

export function Header({ onCreateTask }: HeaderProps) {
  const viewMode = useStore((s) => s.viewMode)
  const setViewMode = useStore((s) => s.setViewMode)
  const filters = useStore((s) => s.filters)
  const setFilter = useStore((s) => s.setFilter)
  const statuses = useStore((s) => s.statuses)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleImportClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const result = await importFromJson(file)
    if (!result.success) {
      alert(result.error)
    }

    // Reset the input so the same file can be re-imported if needed
    e.target.value = ''
  }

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
            onChange={(e) => setFilter({ status: e.target.value as StatusId | 'all' })}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5 text-sm text-[var(--color-text)]"
          >
            <option value="all">All statuses</option>
            {statuses.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <Button variant="ghost" onClick={exportToJson} title="Export tasks as JSON">
            <Download size={16} />
          </Button>
          <Button variant="ghost" onClick={handleImportClick} title="Import tasks from JSON">
            <Upload size={16} />
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileChange}
            className="hidden"
          />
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
