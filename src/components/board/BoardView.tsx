import { useState } from 'react'
import { DndContext } from '@dnd-kit/core'
import { Plus } from 'lucide-react'
import { BoardColumn } from './BoardColumn'
import { BoardDragOverlay } from './BoardDragOverlay'
import { AddColumnForm } from './AddColumnForm'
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

  const [showAddColumn, setShowAddColumn] = useState(false)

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

        {showAddColumn ? (
          <AddColumnForm onClose={() => setShowAddColumn(false)} />
        ) : (
          <button
            type="button"
            onClick={() => setShowAddColumn(true)}
            className="flex h-10 min-w-[280px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--color-border)] text-sm text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
          >
            <Plus size={16} />
            Add Column
          </button>
        )}
      </div>
      <BoardDragOverlay activeTask={activeTask} />
    </DndContext>
  )
}
