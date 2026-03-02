import type { Task, TaskId } from '../../types'
import type { TaskBar } from '../../hooks/useTimelineLayout'
import { hasCycle } from '../../lib/graphUtils'

interface DependencyArrowsProps {
  tasks: Record<TaskId, Task>
  taskBars: TaskBar[]
  headerHeight: number
}

export function DependencyArrows({
  tasks,
  taskBars,
  headerHeight,
}: DependencyArrowsProps) {
  const barMap = new Map(taskBars.map((b) => [b.taskId, b]))
  const arrows: { from: TaskBar; to: TaskBar; color: string }[] = []

  for (const bar of taskBars) {
    const task = tasks[bar.taskId]
    if (!task) continue

    for (const depId of task.dependsOn) {
      const sourceBar = barMap.get(depId)
      if (!sourceBar) continue

      const sourceTask = tasks[depId]
      let color = 'var(--color-warning)' // orange: pending
      if (sourceTask?.status === 'done') {
        color = 'var(--color-success)' // green: done
      }
      if (hasCycle(bar.taskId, tasks)) {
        color = 'var(--color-danger)' // red: cycle
      }

      arrows.push({ from: sourceBar, to: bar, color })
    }
  }

  return (
    <g>
      {arrows.map(({ from, to, color }, i) => {
        const fromX = from.x + from.width
        const fromY = from.y + headerHeight + from.height / 2
        const toX = to.x
        const toY = to.y + headerHeight + to.height / 2

        const controlOffset = Math.abs(toY - fromY) * 0.3 + 20

        const d = `M ${fromX} ${fromY} C ${fromX + controlOffset} ${fromY}, ${toX - controlOffset} ${toY}, ${toX} ${toY}`

        return (
          <g key={`arrow-${i}`}>
            <path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={1.5}
              strokeOpacity={0.7}
              markerEnd={`url(#arrowhead-${i})`}
            />
            <defs>
              <marker
                id={`arrowhead-${i}`}
                markerWidth={8}
                markerHeight={6}
                refX={7}
                refY={3}
                orient="auto"
              >
                <polygon
                  points="0 0, 8 3, 0 6"
                  fill={color}
                  opacity={0.7}
                />
              </marker>
            </defs>
          </g>
        )
      })}
    </g>
  )
}
