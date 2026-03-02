import { useState } from 'react'
import { useShareUrl } from '../hooks/useShareUrl'
import { useTheme } from '../hooks/useTheme'
import { ShareBanner } from '../components/share/ShareBanner'
import { ShareView } from '../components/share/ShareView'
import { ThemePicker } from '../components/layout/ThemePicker'
import { ViewToggle } from '../components/layout/ViewToggle'
import type { ViewMode } from '../types'

export function SharePage() {
  useTheme()
  const { data, error } = useShareUrl()
  const [viewMode, setViewMode] = useState<ViewMode>(data?.viewMode ?? 'list')

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-4">
        <p className="text-sm" style={{ color: 'var(--color-danger)' }}>
          {error}
        </p>
        <a
          href="/"
          className="text-sm font-medium underline"
          style={{ color: 'var(--color-primary)' }}
        >
          Go to the app
        </a>
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-screen">
      <ShareBanner />
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>
            Shared Tasks ({data.tasks.length})
          </h1>
          <ViewToggle current={viewMode} onChange={setViewMode} />
        </div>
        <ThemePicker />
      </div>
      {viewMode === 'list' && (
        <ShareView tasks={data.tasks} statuses={data.statuses} />
      )}
      {viewMode === 'board' && (
        <ShareView tasks={data.tasks} statuses={data.statuses} viewMode="board" columns={data.columns} />
      )}
      {viewMode === 'timeline' && (
        <ShareView tasks={data.tasks} statuses={data.statuses} viewMode="timeline" />
      )}
    </div>
  )
}
