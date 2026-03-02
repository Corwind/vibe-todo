import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useDroppable } from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import type { Task, StatusId } from '../../types'
import { SortableTaskItem } from './SortableTaskItem'

interface ListGroupProps {
  status: StatusId
  label: string
  color: string
  tasks: Task[]
  onTaskClick: (taskId: string) => void
}

export function ListGroup({ status, label, color, tasks, onTaskClick }: ListGroupProps) {
  const [collapsed, setCollapsed] = useState(false)

  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <div className="mb-4">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="mb-2 flex w-full items-center gap-2 rounded-md px-2 py-1 text-sm font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] cursor-pointer"
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
        <span
          className="inline-block h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <span>{label}</span>
        <span className="rounded-full bg-[var(--color-bg-tertiary)] px-2 py-0.5 text-xs font-medium">
          {tasks.length}
        </span>
      </button>
      {!collapsed && (
        <div
          ref={setNodeRef}
          className={`min-h-[2rem] rounded-md transition-colors ${isOver ? 'bg-[var(--color-bg-tertiary)]' : ''}`}
        >
          <SortableContext
            items={tasks.map((t) => t.id)}
            strategy={verticalListSortingStrategy}
            id={status}
          >
            <div className="flex flex-col gap-1 pl-2">
              {tasks.map((task) => (
                <SortableTaskItem
                  key={task.id}
                  task={task}
                  onClick={() => onTaskClick(task.id)}
                />
              ))}
            </div>
          </SortableContext>
        </div>
      )}
    </div>
  )
}
