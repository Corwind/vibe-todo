import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import type { Task } from '../../types'
import { TaskCard } from '../task/TaskCard'

interface SortableTaskItemProps {
  task: Task
  onClick: () => void
}

export function SortableTaskItem({ task, onClick }: SortableTaskItemProps) {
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
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-1 ${isDragging ? 'opacity-50' : ''}`}
    >
      <button
        {...attributes}
        {...listeners}
        className="shrink-0 cursor-grab rounded p-0.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-tertiary)] active:cursor-grabbing"
        tabIndex={-1}
      >
        <GripVertical size={16} />
      </button>
      <div className="flex-1">
        <TaskCard task={task} onClick={onClick} />
      </div>
    </div>
  )
}
