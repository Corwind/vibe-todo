import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { SortableBoardCard } from './SortableBoardCard'
import { ColumnHeader } from './ColumnHeader'
import type { BoardColumn as BoardColumnType, Task, TaskId } from '../../types'

interface BoardColumnProps {
  column: BoardColumnType
  tasks: Record<TaskId, Task>
}

export function BoardColumn({ column, tasks }: BoardColumnProps) {
  const { setNodeRef } = useDroppable({ id: column.id })
  const columnTasks = column.taskIds
    .map((id) => tasks[id])
    .filter(Boolean)

  return (
    <div className="flex min-w-[280px] flex-col rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)]">
      <ColumnHeader title={column.title} taskCount={columnTasks.length} />
      <SortableContext items={column.taskIds} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className="flex flex-1 flex-col gap-2 overflow-y-auto p-2"
          style={{ minHeight: '120px' }}
        >
          {columnTasks.map((task) => (
            <SortableBoardCard key={task.id} task={task} />
          ))}
        </div>
      </SortableContext>
    </div>
  )
}
