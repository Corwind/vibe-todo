import { useMemo, useRef, useState, useCallback } from 'react'
import { format } from 'date-fns'
import { PRIORITY_LABELS, type Task, type TaskPriority, type StatusDefinition, type ViewMode, type BoardColumn } from '../../types'
import { DEFAULT_STATUSES } from '../../store/statusSlice'
import { computeTimelineLayout, type ZoomLevel } from '../../hooks/useTimelineLayout'
import { topologicalSort } from '../../lib/graphUtils'
import { TimelineGrid } from '../timeline/TimelineGrid'
import { isToday } from '../../lib/dateUtils'

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  0: 'var(--color-text-muted)',
  1: 'var(--color-text-secondary)',
  2: 'var(--color-warning)',
  3: 'var(--color-accent)',
  4: 'var(--color-danger)',
}

interface ShareViewProps {
  tasks: Task[]
  statuses?: StatusDefinition[]
  viewMode?: ViewMode
  columns?: BoardColumn[]
}

function getStatusInfo(statusId: string, statuses: StatusDefinition[]): { label: string; color: string } {
  const s = statuses.find((st) => st.id === statusId)
  return { label: s?.label ?? statusId, color: s?.color ?? '#d1d5db' }
}

function ShareListView({ tasks, statuses }: { tasks: Task[]; statuses: StatusDefinition[] }) {
  if (tasks.length === 0) {
    return (
      <p className="py-12 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
        No tasks in this shared list.
      </p>
    )
  }

  return (
    <div className="mx-auto max-w-2xl p-4">
      <ul className="flex flex-col gap-2">
        {tasks.map((task) => {
          const { label, color } = getStatusInfo(task.status, statuses)
          return (
            <li
              key={task.id}
              className="flex items-start gap-3 rounded-lg p-3"
              style={{
                backgroundColor: 'var(--color-bg-secondary)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="text-sm font-medium"
                    style={{ color: 'var(--color-text)' }}
                  >
                    {task.title}
                  </span>
                  <span
                    className="inline-block rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{ backgroundColor: color + '33', color }}
                  >
                    {label}
                  </span>
                  {task.priority > 0 && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: PRIORITY_COLORS[task.priority] }}
                    >
                      {PRIORITY_LABELS[task.priority]}
                    </span>
                  )}
                </div>
                {task.description && (
                  <p
                    className="mt-1 text-xs leading-relaxed"
                    style={{ color: 'var(--color-text-secondary)' }}
                  >
                    {task.description}
                  </p>
                )}
                {task.startDate && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    Start {format(new Date(task.startDate), 'MMM d, yyyy')}
                  </p>
                )}
                {task.dueDate && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    Due {format(new Date(task.dueDate), 'MMM d, yyyy')}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ShareBoardView({ tasks, statuses, columns }: { tasks: Task[]; statuses: StatusDefinition[]; columns?: BoardColumn[] }) {
  const taskMap = useMemo(() => {
    const map: Record<string, Task> = {}
    for (const t of tasks) map[t.id] = t
    return map
  }, [tasks])

  const boardColumns = useMemo(() => {
    // Use shared columns for ordering/titles, but always rebuild taskIds from actual tasks
    const statusOrder = columns
      ? columns.map((c) => c.status)
      : statuses.map((s) => s.id)

    return statusOrder
      .map((statusId) => {
        const col = columns?.find((c) => c.status === statusId)
        const s = statuses.find((st) => st.id === statusId)
        const statusTasks = tasks.filter((t) => t.status === statusId)
        return {
          id: col?.id ?? 'col-' + statusId,
          title: col?.title ?? s?.label ?? statusId,
          status: statusId,
          taskIds: statusTasks.map((t) => t.id),
        }
      })
      .filter((col) => {
        const s = statuses.find((st) => st.id === col.status)
        return col.taskIds.length > 0 || s?.isDefault
      })
  }, [columns, tasks, statuses])

  return (
    <div className="flex gap-4 overflow-x-auto p-4 pb-4" style={{ minHeight: '300px' }}>
      {boardColumns.map((col) => {
        const { color } = getStatusInfo(col.status, statuses)
        const colTasks = col.taskIds.map((id) => taskMap[id]).filter(Boolean)
        return (
          <div key={col.id} className="flex min-w-[260px] flex-col rounded-xl border border-[var(--color-border)]" style={{ backgroundColor: 'var(--color-bg-secondary)' }}>
            <div className="px-3 py-2" style={{ borderTop: `3px solid ${color}` }}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{col.title}</h3>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-medium" style={{ backgroundColor: 'var(--color-bg-tertiary)', color: 'var(--color-text-secondary)' }}>
                  {colTasks.length}
                </span>
              </div>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-2" style={{ minHeight: '80px' }}>
              {colTasks.map((task) => (
                <div key={task.id} className="rounded-lg border border-[var(--color-border)] p-2.5" style={{ backgroundColor: 'var(--color-bg)' }}>
                  <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>{task.title}</p>
                  {task.priority > 0 && (
                    <span className="mt-1 text-xs" style={{ color: PRIORITY_COLORS[task.priority] }}>
                      {PRIORITY_LABELS[task.priority]}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const HEADER_HEIGHT = 48
const LEFT_PANEL_WIDTH = 250

function ShareTimelineView({ tasks, statuses }: { tasks: Task[]; statuses: StatusDefinition[] }) {
  const [zoom, setZoom] = useState<ZoomLevel>('day')
  const gridRef = useRef<HTMLDivElement>(null)
  const leftPanelRef = useRef<HTMLDivElement>(null)

  const taskMap = useMemo(() => {
    const map: Record<string, Task> = {}
    for (const t of tasks) map[t.id] = t
    return map
  }, [tasks])

  const taskList = useMemo(() => topologicalSort(taskMap), [taskMap])
  const layout = useMemo(() => computeTimelineLayout(taskList, zoom), [taskList, zoom])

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
      <div className="flex items-center justify-center h-64 text-sm" style={{ color: 'var(--color-text-muted)' }}>
        No tasks in this shared timeline.
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full" style={{ minHeight: '400px' }}>
      <div className="flex items-center gap-2 px-4 py-2 border-b border-[var(--color-border)]">
        {(['day', '3-day', 'week'] as ZoomLevel[]).map((z) => (
          <button
            key={z}
            onClick={() => setZoom(z)}
            className={`px-2 py-1 text-xs rounded cursor-pointer ${zoom === z ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]'}`}
          >
            {z === 'day' ? 'Day' : z === '3-day' ? '3 Day' : 'Week'}
          </button>
        ))}
        <button onClick={scrollToToday} className="px-2 py-1 text-xs rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] cursor-pointer">Today</button>
      </div>
      <div className="flex flex-1" style={{ minHeight: 0 }}>
        <div ref={leftPanelRef} className="shrink-0 overflow-hidden" style={{ width: LEFT_PANEL_WIDTH, borderRight: '1px solid var(--color-border)', background: 'var(--color-bg)' }}>
          <div className="flex items-end px-3 pb-1 text-xs font-semibold" style={{ height: HEADER_HEIGHT, color: 'var(--color-text-secondary)', borderBottom: '1px solid var(--color-border)', opacity: 0.5 }}>Task</div>
          {taskList.map((task) => {
            const { color } = getStatusInfo(task.status, statuses)
            return (
              <div key={task.id} className="flex items-center px-3 text-sm truncate" style={{ height: layout.rowHeight, color: task.status === 'done' ? 'var(--color-text-muted)' : 'var(--color-text)' }} title={task.title}>
                <span className="w-2 h-2 rounded-full shrink-0 mr-2" style={{ background: color }} />
                <span className="truncate">{task.title}</span>
              </div>
            )
          })}
        </div>
        <div ref={gridRef} className="flex-1 overflow-auto" style={{ background: 'var(--color-bg-secondary)' }} onScroll={handleGridScroll}>
          <div style={{ position: 'relative', width: layout.totalWidth, height: layout.totalHeight + HEADER_HEIGHT }}>
            <div style={{ position: 'absolute', inset: 0 }}>
              <TimelineGrid layout={layout} />
            </div>
            <svg width={layout.totalWidth} height={layout.totalHeight + HEADER_HEIGHT} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
              {layout.taskBars.map((bar) => {
                const task = taskMap[bar.taskId]
                if (!task) return null
                const { color } = getStatusInfo(task.status, statuses)
                const opacity = task.status === 'archived' ? 0.5 : 0.85
                return (
                  <g key={bar.taskId}>
                    <rect x={bar.x} y={bar.y + HEADER_HEIGHT} width={bar.width} height={bar.height} rx={4} fill={color} opacity={opacity} />
                    {bar.width > 50 && (
                      <text x={bar.x + 8} y={bar.y + HEADER_HEIGHT + bar.height / 2} dominantBaseline="central" fontSize={11} fill="#fff" style={{ pointerEvents: 'none' }}>
                        <tspan>{task.title.length > Math.floor(bar.width / 7) ? task.title.slice(0, Math.floor(bar.width / 7) - 1) + '\u2026' : task.title}</tspan>
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}

export function ShareView({ tasks, statuses, viewMode, columns }: ShareViewProps) {
  const resolvedStatuses = statuses ?? DEFAULT_STATUSES

  if (viewMode === 'board') {
    return <ShareBoardView tasks={tasks} statuses={resolvedStatuses} columns={columns} />
  }
  if (viewMode === 'timeline') {
    return <ShareTimelineView tasks={tasks} statuses={resolvedStatuses} />
  }
  return <ShareListView tasks={tasks} statuses={resolvedStatuses} />
}
