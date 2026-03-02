import { useMemo } from 'react'
import type { Task } from '../types'
import { toStartOfDay, daysBetween, getDayRange, addDays } from '../lib/dateUtils'

export type ZoomLevel = 'day' | '3-day' | 'week'

const DAY_WIDTH: Record<ZoomLevel, number> = {
  day: 60,
  '3-day': 20,
  week: 8,
}

const ROW_HEIGHT = 40
const BAR_HEIGHT = 28
const BAR_VERTICAL_PADDING = (ROW_HEIGHT - BAR_HEIGHT) / 2
const DEFAULT_BAR_DAYS = 3

export interface TaskBar {
  taskId: string
  x: number
  y: number
  width: number
  height: number
}

export interface TimelineLayout {
  taskBars: TaskBar[]
  dateColumns: Date[]
  totalWidth: number
  totalHeight: number
  rowHeight: number
  dayWidth: number
}

/**
 * Pure computation: given tasks and zoom level, produces pixel positions.
 * Exported for testing without React.
 */
export function computeTimelineLayout(
  tasks: Task[],
  zoom: ZoomLevel
): TimelineLayout {
  if (tasks.length === 0) {
    return {
      taskBars: [],
      dateColumns: [],
      totalWidth: 0,
      totalHeight: 0,
      rowHeight: ROW_HEIGHT,
      dayWidth: DAY_WIDTH[zoom],
    }
  }

  const dayWidth = DAY_WIDTH[zoom]
  const sorted = [...tasks].sort((a, b) => a.sortOrder - b.sortOrder)

  // Determine date range across all tasks
  const firstStart = sorted[0].startDate ?? sorted[0].createdAt
  let earliest = toStartOfDay(firstStart)
  let latest = toStartOfDay(firstStart)

  for (const task of sorted) {
    const start = toStartOfDay(task.startDate ?? task.createdAt)
    const end = task.dueDate
      ? toStartOfDay(task.dueDate)
      : addDays(start, DEFAULT_BAR_DAYS)

    if (start < earliest) earliest = start
    if (end > latest) latest = end
  }

  const dateColumns = getDayRange(earliest, latest, 3)
  const rangeStart = dateColumns[0]

  const taskBars: TaskBar[] = sorted.map((task, index) => {
    const taskStart = toStartOfDay(task.startDate ?? task.createdAt)
    const taskEnd = task.dueDate
      ? toStartOfDay(task.dueDate)
      : addDays(taskStart, DEFAULT_BAR_DAYS)

    const startOffset = daysBetween(rangeStart, taskStart)
    const spanDays = daysBetween(taskStart, taskEnd)

    return {
      taskId: task.id,
      x: startOffset * dayWidth,
      y: index * ROW_HEIGHT + BAR_VERTICAL_PADDING,
      width: Math.max(spanDays, 1) * dayWidth,
      height: BAR_HEIGHT,
    }
  })

  return {
    taskBars,
    dateColumns,
    totalWidth: dateColumns.length * dayWidth,
    totalHeight: sorted.length * ROW_HEIGHT,
    rowHeight: ROW_HEIGHT,
    dayWidth,
  }
}

export function useTimelineLayout(
  tasks: Task[],
  zoom: ZoomLevel
): TimelineLayout {
  return useMemo(() => computeTimelineLayout(tasks, zoom), [tasks, zoom])
}
