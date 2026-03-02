import { useState, useCallback } from 'react'
import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import { SortableBoardColumn } from './SortableBoardColumn'
import { BoardTaskCard } from './BoardTaskCard'
import { AddColumnForm } from './AddColumnForm'
import { Modal } from '../common/Modal'
import { TaskDetail } from '../task/TaskDetail'
import { TaskForm } from '../task/TaskForm'
import { useBoard } from '../../hooks/useBoard'
import type { TaskId } from '../../types'

export function BoardView() {
  const {
    columns,
    tasks,
    activeTask,
    activeColumn,
    onDragStart,
    onDragOver,
    onDragEnd,
    collisionDetection,
  } = useBoard()

  const [showAddColumn, setShowAddColumn] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState<TaskId | null>(null)
  const [editingId, setEditingId] = useState<TaskId | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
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

  const columnIds = columns.map((c) => c.id)

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
          <div className="flex gap-4 overflow-x-auto pb-4" style={{ minHeight: '400px' }}>
            {columns.map((column) => (
              <SortableBoardColumn key={column.id} column={column} tasks={tasks} onTaskClick={handleTaskClick} />
            ))}

            {showAddColumn ? (
              <AddColumnForm onClose={() => setShowAddColumn(false)} />
            ) : (
              <button
                type="button"
                onClick={() => setShowAddColumn(true)}
                className="flex h-10 w-[280px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--color-border)] text-sm text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
              >
                <Plus size={16} />
                Add Column
              </button>
            )}
          </div>
        </SortableContext>

        <DragOverlay>
          {activeTask ? (
            <div style={{ transform: 'scale(1.03)' }} className="shadow-lg rounded-lg">
              <BoardTaskCard task={activeTask} />
            </div>
          ) : activeColumn ? (
            <div className="w-[280px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-4 py-3 shadow-lg opacity-90">
              <p className="text-sm font-semibold text-[var(--color-text)]">{activeColumn.title}</p>
              <p className="text-xs text-[var(--color-text-muted)]">
                {activeColumn.taskIds.length} {activeColumn.taskIds.length === 1 ? 'task' : 'tasks'}
              </p>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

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
    </>
  )
}
