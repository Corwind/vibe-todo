import { useState, useCallback } from 'react'
import { useStore } from '../store'
import { AppShell } from '../components/layout/AppShell'
import { Header } from '../components/layout/Header'
import { ListView } from '../components/list/ListView'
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
      {viewMode === 'board' && <div className="p-4 text-[var(--color-text-secondary)]">Board view — coming soon</div>}
      {viewMode === 'timeline' && <div className="p-4 text-[var(--color-text-secondary)]">Timeline view — coming soon</div>}

      <Modal open={showCreateForm} onClose={handleCloseCreate} title="New Task">
        <TaskForm taskId={null} onClose={handleCloseCreate} />
      </Modal>
    </AppShell>
  )
}
