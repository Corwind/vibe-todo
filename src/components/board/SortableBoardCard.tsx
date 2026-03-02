import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { BoardTaskCard } from './BoardTaskCard'
import type { Task, TaskId } from '../../types'

interface SortableBoardCardProps {
  task: Task
  onTaskClick?: (taskId: TaskId) => void
}

export function SortableBoardCard({ task, onTaskClick }: SortableBoardCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, data: { type: 'task' } })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const handleClick = () => {
    if (!isDragging && onTaskClick) {
      onTaskClick(task.id)
    }
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <BoardTaskCard task={task} isDragging={isDragging} onClick={handleClick} />
    </div>
  )
}
