import { useState, useCallback } from 'react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useStore } from '../../store'
import { TASK_STATUSES } from '../../lib/constants'
import { useFilteredTasksByStatus } from '../../hooks/useFilteredTasks'
import { ListGroup } from './ListGroup'
import { Modal } from '../common/Modal'
import { TaskDetail } from '../task/TaskDetail'
import { TaskForm } from '../task/TaskForm'
import { EmptyState } from '../common/EmptyState'
import { Button } from '../common/Button'
import { Plus } from 'lucide-react'
import type { TaskId } from '../../types'

interface ListViewProps {
  onCreateTask: () => void
}

export function ListView({ onCreateTask }: ListViewProps) {
  const reorderTask = useStore((s) => s.reorderTask)
  const tasks = useStore((s) => s.tasks)
  const filters = useStore((s) => s.filters)

  const [selectedTaskId, setSelectedTaskId] = useState<TaskId | null>(null)
  const [editingId, setEditingId] = useState<TaskId | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const todoTasks = useFilteredTasksByStatus('todo')
  const inProgressTasks = useFilteredTasksByStatus('in-progress')
  const doneTasks = useFilteredTasksByStatus('done')
  const archivedTasks = useFilteredTasksByStatus('archived')

  const totalVisible = todoTasks.length + inProgressTasks.length + doneTasks.length + archivedTasks.length
  const totalTasks = Object.keys(tasks).length

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  )

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over || active.id === over.id) return

      const activeId = active.id as string
      const overId = over.id as string

      const overTask = tasks[overId]
      if (overTask) {
        reorderTask(activeId, overTask.sortOrder)
      }
    },
    [tasks, reorderTask],
  )

  const handleTaskClick = useCallback((taskId: TaskId) => {
    setSelectedTaskId(taskId)
  }, [])

  const handleEdit = useCallback(() => {
    setEditingId(selectedTaskId)
    setSelectedTaskId(null)
  }, [selectedTaskId])

  const handleCloseDetail = useCallback(() => setSelectedTaskId(null), [])
  const handleCloseEdit = useCallback(() => setEditingId(null), [])

  // Determine which groups to show based on filter
  const showAllStatuses = filters.status === 'all'
  const statusGroups = showAllStatuses
    ? TASK_STATUSES.filter((s) => s.value !== 'archived' || showArchived)
    : TASK_STATUSES.filter((s) => s.value === filters.status)

  const getTasksForStatus = (status: string) => {
    switch (status) {
      case 'todo': return todoTasks
      case 'in-progress': return inProgressTasks
      case 'done': return doneTasks
      case 'archived': return archivedTasks
      default: return []
    }
  }

  if (totalTasks === 0) {
    return (
      <div className="p-4">
        <EmptyState
          message="No tasks yet. Create your first task to get started!"
          action={
            <Button onClick={onCreateTask}>
              <Plus size={16} />
              Create Task
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="p-4">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        {statusGroups.map((s) => (
          <ListGroup
            key={s.value}
            status={s.value}
            label={s.label}
            tasks={getTasksForStatus(s.value)}
            onTaskClick={handleTaskClick}
          />
        ))}
      </DndContext>

      {showAllStatuses && !showArchived && archivedTasks.length > 0 && (
        <button
          onClick={() => setShowArchived(true)}
          className="mt-2 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)] cursor-pointer"
        >
          Show archived ({archivedTasks.length})
        </button>
      )}

      {totalVisible === 0 && totalTasks > 0 && (
        <EmptyState message="No tasks match your filters." />
      )}

      <Modal open={selectedTaskId !== null} onClose={handleCloseDetail} title="Task Details">
        {selectedTaskId && (
          <TaskDetail
            taskId={selectedTaskId}
            onEdit={handleEdit}
            onClose={handleCloseDetail}
          />
        )}
      </Modal>

      <Modal open={editingId !== null} onClose={handleCloseEdit} title={editingId ? 'Edit Task' : 'New Task'}>
        <TaskForm taskId={editingId} onClose={handleCloseEdit} />
      </Modal>
    </div>
  )
}
