import { useStore } from '../store'
import { TimelineView } from '../components/timeline/TimelineView'

export function AppPage() {
  const viewMode = useStore((s) => s.viewMode)

  return (
    <div className="flex-1 overflow-auto p-4">
      {viewMode === 'list' && <div>List view — coming soon</div>}
      {viewMode === 'board' && <div>Board view — coming soon</div>}
      {viewMode === 'timeline' && <TimelineView />}
    </div>
  )
}
