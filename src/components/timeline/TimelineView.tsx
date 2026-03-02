import { useRef, useState, useCallback } from 'react'
import { useStore } from '../../store'
import { useTimelineLayout, type ZoomLevel } from '../../hooks/useTimelineLayout'
import { topologicalSort } from '../../lib/graphUtils'
import { isToday } from '../../lib/dateUtils'
import { TimelineControls } from './TimelineControls'
import { TimelineGrid } from './TimelineGrid'
import { TimelineRow } from './TimelineRow'
import { DependencyArrows } from './DependencyArrows'

const LEFT_PANEL_WIDTH = 250
const HEADER_HEIGHT = 48

export function TimelineView() {
  const tasks = useStore((s) => s.tasks)
  const [zoom, setZoom] = useState<ZoomLevel>('day')
  const gridRef = useRef<HTMLDivElement>(null)
  const leftPanelRef = useRef<HTMLDivElement>(null)

  const taskList = topologicalSort(tasks)
  const layout = useTimelineLayout(taskList, zoom)

  const handleGridScroll = useCallback(() => {
    if (gridRef.current && leftPanelRef.current) {
      leftPanelRef.current.scrollTop = gridRef.current.scrollTop
    }
  }, [])

  const scrollToToday = useCallback(() => {
    if (!gridRef.current || layout.dateColumns.length === 0) return
    const todayIndex = layout.dateColumns.findIndex((d) => isToday(d))
    if (todayIndex >= 0) {
      const x = todayIndex * layout.dayWidth - gridRef.current.clientWidth / 2
      gridRef.current.scrollTo({ left: Math.max(0, x), behavior: 'smooth' })
    }
  }, [layout])

  if (taskList.length === 0) {
    return (
      <div
        className="flex items-center justify-center h-64 text-sm"
        style={{ color: 'var(--color-text-muted)' }}
      >
        No tasks yet. Add some tasks to see them on the timeline.
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full" style={{ minHeight: 0 }}>
      <TimelineControls zoom={zoom} onZoomChange={setZoom} onScrollToToday={scrollToToday} />
      <div className="flex flex-1" style={{ minHeight: 0 }}>
        {/* Left panel: task labels */}
        <div
          ref={leftPanelRef}
          className="shrink-0 overflow-hidden"
          style={{
            width: LEFT_PANEL_WIDTH,
            borderRight: '1px solid var(--color-border)',
            background: 'var(--color-bg)',
          }}
        >
          {/* Spacer matching header height */}
          <div
            className="flex items-end px-3 pb-1 text-xs font-semibold"
            style={{
              height: HEADER_HEIGHT,
              color: 'var(--color-text-secondary)',
              borderBottom: '1px solid var(--color-border)',
              opacity: 0.5,
            }}
          >
            Task
          </div>
          {/* Task rows */}
          {taskList.map((task) => (
            <div
              key={task.id}
              className="flex items-center px-3 text-sm truncate"
              style={{
                height: layout.rowHeight,
                color: task.status === 'done' ? 'var(--color-text-muted)' : 'var(--color-text)',
                borderBottom: '1px solid var(--color-border)',
                borderBottomWidth: 0,
              }}
              title={task.title}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0 mr-2"
                style={{
                  background:
                    task.status === 'done'
                      ? 'var(--color-success)'
                      : task.status === 'in-progress'
                        ? 'var(--color-primary)'
                        : 'var(--color-text-muted)',
                }}
              />
              <span className="truncate">{task.title}</span>
            </div>
          ))}
        </div>

        {/* Right panel: scrollable grid */}
        <div
          ref={gridRef}
          className="flex-1 overflow-auto"
          style={{ background: 'var(--color-bg-secondary)' }}
          onScroll={handleGridScroll}
        >
          <div style={{ position: 'relative', width: layout.totalWidth, height: layout.totalHeight + HEADER_HEIGHT }}>
            {/* Grid background */}
            <div style={{ position: 'absolute', inset: 0 }}>
              <TimelineGrid layout={layout} />
            </div>

            {/* Task bars + arrows */}
            <svg
              width={layout.totalWidth}
              height={layout.totalHeight + HEADER_HEIGHT}
              style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
            >
              {layout.taskBars.map((bar) => {
                const task = tasks[bar.taskId]
                if (!task) return null
                return (
                  <TimelineRow
                    key={bar.taskId}
                    task={task}
                    bar={bar}
                    headerHeight={HEADER_HEIGHT}
                  />
                )
              })}
              <DependencyArrows
                tasks={tasks}
                taskBars={layout.taskBars}
                headerHeight={HEADER_HEIGHT}
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}
