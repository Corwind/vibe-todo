import type { Task, TaskStatus } from '../../types'
import type { TaskBar } from '../../hooks/useTimelineLayout'

interface TimelineRowProps {
  task: Task
  bar: TaskBar
  headerHeight: number
}

const STATUS_COLORS: Record<TaskStatus, string> = {
  'todo': 'var(--color-text-muted)',
  'in-progress': 'var(--color-primary)',
  'done': 'var(--color-success)',
  'archived': 'var(--color-border)',
}

export function TimelineRow({ task, bar, headerHeight }: TimelineRowProps) {
  const fill = STATUS_COLORS[task.status]
  const opacity = task.status === 'archived' ? 0.5 : 0.85

  return (
    <g>
      <rect
        x={bar.x}
        y={bar.y + headerHeight}
        width={bar.width}
        height={bar.height}
        rx={4}
        fill={fill}
        opacity={opacity}
      />
      {/* Task title inside bar (only when wide enough) */}
      {bar.width > 50 && (
        <text
          x={bar.x + 8}
          y={bar.y + headerHeight + bar.height / 2}
          dominantBaseline="central"
          fontSize={11}
          fill="#fff"
          style={{ pointerEvents: 'none' }}
        >
          <tspan>
            {task.title.length > Math.floor(bar.width / 7)
              ? task.title.slice(0, Math.floor(bar.width / 7) - 1) + '\u2026'
              : task.title}
          </tspan>
        </text>
      )}
    </g>
  )
}
