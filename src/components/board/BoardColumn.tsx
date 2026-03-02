import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { SortableBoardCard } from './SortableBoardCard'
import { ColumnHeader } from './ColumnHeader'
import { useStore } from '../../store'
import { getStatusColor } from '../../lib/statusColors'
import type { BoardColumn as BoardColumnType, Task, TaskId } from '../../types'

interface BoardColumnProps {
  column: BoardColumnType
  tasks: Record<TaskId, Task>
  onTaskClick?: (taskId: TaskId) => void
  dragHandleProps?: Record<string, unknown>
}

export function BoardColumn({ column, tasks, onTaskClick, dragHandleProps }: BoardColumnProps) {
  const { setNodeRef } = useDroppable({ id: 'dropzone-' + column.id })
  const removeStatus = useStore((s) => s.removeStatus)
  const statuses = useStore((s) => s.statuses)

  const statusDef = statuses.find((s) => s.id === column.status)
  const color = getStatusColor(column.status)
  const isDefault = statusDef?.isDefault ?? false

  const columnTasks = column.taskIds
    .map((id) => tasks[id])
    .filter(Boolean)

  const handleDelete = () => {
    removeStatus(column.status)
  }

  return (
    <div className="flex w-[280px] min-w-[280px] shrink-0 flex-col rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)]">
      <ColumnHeader
        title={column.title}
        taskCount={columnTasks.length}
        color={color}
        isDefault={isDefault}
        onDelete={!isDefault ? handleDelete : undefined}
        dragHandleProps={dragHandleProps}
      />
      <SortableContext items={column.taskIds} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className="flex flex-1 flex-col gap-2 overflow-y-auto p-2"
          style={{ minHeight: '120px' }}
        >
          {columnTasks.map((task) => (
            <SortableBoardCard key={task.id} task={task} onTaskClick={onTaskClick} />
          ))}
        </div>
      </SortableContext>
    </div>
  )
}
