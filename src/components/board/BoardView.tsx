import { DndContext } from '@dnd-kit/core'
import { BoardColumn } from './BoardColumn'
import { BoardDragOverlay } from './BoardDragOverlay'
import { useBoard } from '../../hooks/useBoard'

export function BoardView() {
  const {
    columns,
    tasks,
    activeTask,
    onDragStart,
    onDragOver,
    onDragEnd,
    collisionDetection,
  } = useBoard()

  return (
    <DndContext
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
    >
      <div className="flex gap-4 overflow-x-auto pb-4" style={{ minHeight: '400px' }}>
        {columns.map((column) => (
          <BoardColumn key={column.id} column={column} tasks={tasks} />
        ))}
      </div>
      <BoardDragOverlay activeTask={activeTask} />
    </DndContext>
  )
}
