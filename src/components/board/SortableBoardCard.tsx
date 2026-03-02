import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { BoardTaskCard } from './BoardTaskCard'
import type { Task } from '../../types'

interface SortableBoardCardProps {
  task: Task
}

export function SortableBoardCard({ task }: SortableBoardCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <BoardTaskCard task={task} isDragging={isDragging} />
    </div>
  )
}
