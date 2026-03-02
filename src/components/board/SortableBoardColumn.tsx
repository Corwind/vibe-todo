import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { BoardColumn } from './BoardColumn'
import type { BoardColumn as BoardColumnType, Task, TaskId } from '../../types'

interface SortableBoardColumnProps {
  column: BoardColumnType
  tasks: Record<TaskId, Task>
  onTaskClick?: (taskId: TaskId) => void
}

export function SortableBoardColumn({ column, tasks, onTaskClick }: SortableBoardColumnProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id, data: { type: 'column' } })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style}>
      <BoardColumn
        column={column}
        tasks={tasks}
        onTaskClick={onTaskClick}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  )
}
