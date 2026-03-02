import { useState, useCallback, useMemo } from 'react'
import {
  DndContext,
  closestCorners,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useStore } from '../../store'
import { useFilteredTasks } from '../../hooks/useFilteredTasks'
import { ListGroup } from './ListGroup'
import { Modal } from '../common/Modal'
import { TaskDetail } from '../task/TaskDetail'
import { TaskForm } from '../task/TaskForm'
import { TaskCard } from '../task/TaskCard'
import { EmptyState } from '../common/EmptyState'
import { Button } from '../common/Button'
import { Plus } from 'lucide-react'
import type { Task, TaskId, StatusId } from '../../types'

interface ListViewProps {
  onCreateTask: () => void
}

export function ListView({ onCreateTask }: ListViewProps) {
  const reorderTask = useStore((s) => s.reorderTask)
  const updateTask = useStore((s) => s.updateTask)
  const syncColumnsFromTasks = useStore((s) => s.syncColumnsFromTasks)
  const tasks = useStore((s) => s.tasks)
  const filters = useStore((s) => s.filters)
  const statuses = useStore((s) => s.statuses)

  const [selectedTaskId, setSelectedTaskId] = useState<TaskId | null>(null)
  const [editingId, setEditingId] = useState<TaskId | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [activeTaskId, setActiveTaskId] = useState<TaskId | null>(null)

  const filteredTasks = useFilteredTasks()

  const tasksByStatus = useMemo(() => {
    const grouped: Record<StatusId, Task[]> = {}
    for (const status of statuses) {
      grouped[status.id] = []
    }
    for (const task of filteredTasks) {
      if (grouped[task.status]) {
        grouped[task.status].push(task)
      }
    }
    return grouped
  }, [filteredTasks, statuses])

  const totalVisible = filteredTasks.length
  const totalTasks = Object.keys(tasks).length

  const archivedCount = tasksByStatus['archived']?.length ?? 0

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  )

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveTaskId(event.active.id as TaskId)
  }, [])

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveTaskId(null)

      const { active, over } = event
      if (!over) return

      const activeId = active.id as string
      const overId = over.id as string
      const activeTask = tasks[activeId]
      if (!activeTask) return

      // Determine the target status from the drop target
      const sortableContainerId = over.data?.current?.sortable?.containerId as string | undefined

      // If dropped on a sortable item, the containerId is the status group
      // If dropped on the droppable group container itself, over.id is the status id
      const targetStatus: StatusId | undefined = sortableContainerId ?? (
        statuses.some((s) => s.id === overId) ? overId : undefined
      )

      if (targetStatus && targetStatus !== activeTask.status) {
        // Cross-group move: update status
        updateTask(activeId, { status: targetStatus })
        syncColumnsFromTasks()
      } else if (active.id !== over.id) {
        // Same-group reorder
        const overTask = tasks[overId]
        if (overTask) {
          reorderTask(activeId, overTask.sortOrder)
        }
      }
    },
    [tasks, statuses, reorderTask, updateTask, syncColumnsFromTasks],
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
    ? statuses.filter((s) => s.id !== 'archived' || showArchived)
    : statuses.filter((s) => s.id === filters.status)

  const activeTask = activeTaskId ? tasks[activeTaskId] : null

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
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        {statusGroups.map((s) => (
          <ListGroup
            key={s.id}
            status={s.id}
            label={s.label}
            color={s.color}
            tasks={tasksByStatus[s.id] ?? []}
            onTaskClick={handleTaskClick}
          />
        ))}

        <DragOverlay dropAnimation={null}>
          {activeTask ? (
            <div className="opacity-80">
              <TaskCard task={activeTask} onClick={() => {}} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {showAllStatuses && !showArchived && archivedCount > 0 && (
        <button
          onClick={() => setShowArchived(true)}
          className="mt-2 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)] cursor-pointer"
        >
          Show archived ({archivedCount})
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
