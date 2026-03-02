import { ZoomIn, ZoomOut, CalendarDays } from 'lucide-react'
import type { ZoomLevel } from '../../hooks/useTimelineLayout'

interface TimelineControlsProps {
  zoom: ZoomLevel
  onZoomChange: (zoom: ZoomLevel) => void
  onScrollToToday: () => void
}

const ZOOM_LEVELS: ZoomLevel[] = ['week', '3-day', 'day']

export function TimelineControls({
  zoom,
  onZoomChange,
  onScrollToToday,
}: TimelineControlsProps) {
  const currentIndex = ZOOM_LEVELS.indexOf(zoom)

  const zoomIn = () => {
    if (currentIndex < ZOOM_LEVELS.length - 1) {
      onZoomChange(ZOOM_LEVELS[currentIndex + 1])
    }
  }

  const zoomOut = () => {
    if (currentIndex > 0) {
      onZoomChange(ZOOM_LEVELS[currentIndex - 1])
    }
  }

  return (
    <div className="flex items-center gap-2 p-2" style={{ borderBottom: '1px solid var(--color-border)' }}>
      <button
        onClick={zoomOut}
        disabled={currentIndex === 0}
        className="p-1.5 rounded"
        style={{
          color: currentIndex === 0 ? 'var(--color-text-muted)' : 'var(--color-text)',
          background: 'var(--color-bg-secondary)',
        }}
        title="Zoom out"
      >
        <ZoomOut size={16} />
      </button>
      <span
        className="text-xs font-medium min-w-[50px] text-center"
        style={{ color: 'var(--color-text-secondary)' }}
      >
        {zoom === 'day' ? '1 day' : zoom === '3-day' ? '3 days' : '1 week'}
      </span>
      <button
        onClick={zoomIn}
        disabled={currentIndex === ZOOM_LEVELS.length - 1}
        className="p-1.5 rounded"
        style={{
          color: currentIndex === ZOOM_LEVELS.length - 1 ? 'var(--color-text-muted)' : 'var(--color-text)',
          background: 'var(--color-bg-secondary)',
        }}
        title="Zoom in"
      >
        <ZoomIn size={16} />
      </button>
      <div style={{ width: 1, height: 20, background: 'var(--color-border)' }} />
      <button
        onClick={onScrollToToday}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium"
        style={{
          color: 'var(--color-primary)',
          background: 'var(--color-bg-secondary)',
        }}
        title="Scroll to today"
      >
        <CalendarDays size={14} />
        Today
      </button>
    </div>
  )
}
