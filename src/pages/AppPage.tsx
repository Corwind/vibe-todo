import { useState, useCallback } from 'react'
import { useStore } from '../store'
import { AppShell } from '../components/layout/AppShell'
import { Header } from '../components/layout/Header'
import { ListView } from '../components/list/ListView'
import { BoardView } from '../components/board/BoardView'
import { TimelineView } from '../components/timeline/TimelineView'
import { Modal } from '../components/common/Modal'
import { TaskForm } from '../components/task/TaskForm'

export function AppPage() {
  const viewMode = useStore((s) => s.viewMode)
  const [showCreateForm, setShowCreateForm] = useState(false)

  const handleCreateTask = useCallback(() => setShowCreateForm(true), [])
  const handleCloseCreate = useCallback(() => setShowCreateForm(false), [])

  return (
    <AppShell header={<Header onCreateTask={handleCreateTask} />}>
      {viewMode === 'list' && <ListView onCreateTask={handleCreateTask} />}
      {viewMode === 'board' && <BoardView />}
      {viewMode === 'timeline' && <TimelineView />}

      <Modal open={showCreateForm} onClose={handleCloseCreate} title="New Task">
        <TaskForm taskId={null} onClose={handleCloseCreate} />
      </Modal>
    </AppShell>
  )
}
