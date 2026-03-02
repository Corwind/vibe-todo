import { DragOverlay } from '@dnd-kit/core'
import { BoardTaskCard } from './BoardTaskCard'
import type { Task } from '../../types'

interface BoardDragOverlayProps {
  activeTask: Task | null
}

export function BoardDragOverlay({ activeTask }: BoardDragOverlayProps) {
  return (
    <DragOverlay>
      {activeTask ? (
        <div style={{ transform: 'scale(1.03)' }} className="shadow-lg rounded-lg">
          <BoardTaskCard task={activeTask} />
        </div>
      ) : null}
    </DragOverlay>
  )
}
