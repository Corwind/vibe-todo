import { describe, it, expect } from 'vitest'
import { computeTimelineLayout, type ZoomLevel } from '../hooks/useTimelineLayout'
import type { Task } from '../types'

function makeTask(
  id: string,
  overrides: Partial<Task> = {}
): Task {
  return {
    id,
    title: `Task ${id}`,
    description: '',
    status: 'todo',
    priority: 0,
    dueDate: null,
    startDate: null,
    dependsOn: [],
    sortOrder: 0,
    createdAt: '2026-01-15T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z',
    ...overrides,
  }
}

const DAY_WIDTH: Record<ZoomLevel, number> = {
  day: 60,
  '3-day': 20,
  week: 8,
}

describe('computeTimelineLayout', () => {
  it('returns empty layout for no tasks', () => {
    const layout = computeTimelineLayout([], 'day')
    expect(layout.taskBars).toEqual([])
    expect(layout.totalWidth).toBe(0)
    expect(layout.dateColumns).toEqual([])
  })

  it('computes a bar for a task with createdAt and dueDate', () => {
    const tasks = [
      makeTask('a', {
        createdAt: '2026-01-10T00:00:00.000Z',
        dueDate: '2026-01-15',
      }),
    ]
    const layout = computeTimelineLayout(tasks, 'day')

    expect(layout.taskBars).toHaveLength(1)
    const bar = layout.taskBars[0]
    expect(bar.taskId).toBe('a')
    // 5 days span -> width = 5 * DAY_WIDTH.day
    expect(bar.width).toBe(5 * DAY_WIDTH.day)
    expect(bar.height).toBe(28)
  })

  it('gives default 3-day width for tasks without dueDate', () => {
    const tasks = [
      makeTask('a', { createdAt: '2026-01-10T00:00:00.000Z' }),
    ]
    const layout = computeTimelineLayout(tasks, 'day')

    expect(layout.taskBars).toHaveLength(1)
    expect(layout.taskBars[0].width).toBe(3 * DAY_WIDTH.day)
  })

  it('places tasks in consecutive rows', () => {
    const tasks = [
      makeTask('a', { sortOrder: 0, createdAt: '2026-01-10T00:00:00.000Z' }),
      makeTask('b', { sortOrder: 1, createdAt: '2026-01-12T00:00:00.000Z' }),
    ]
    const layout = computeTimelineLayout(tasks, 'day')

    expect(layout.taskBars).toHaveLength(2)
    const [barA, barB] = layout.taskBars
    expect(barA.y).toBe(6) // (40 - 28) / 2 padding
    expect(barB.y).toBe(46) // 40 + 6
  })

  it('adjusts column width based on zoom level', () => {
    const tasks = [
      makeTask('a', {
        createdAt: '2026-01-10T00:00:00.000Z',
        dueDate: '2026-01-15',
      }),
    ]
    const layoutDay = computeTimelineLayout(tasks, 'day')
    const layout3Day = computeTimelineLayout(tasks, '3-day')
    const layoutWeek = computeTimelineLayout(tasks, 'week')

    expect(layoutDay.taskBars[0].width).toBe(5 * DAY_WIDTH.day)
    expect(layout3Day.taskBars[0].width).toBe(5 * DAY_WIDTH['3-day'])
    expect(layoutWeek.taskBars[0].width).toBe(5 * DAY_WIDTH.week)
  })

  it('generates dateColumns spanning the task range', () => {
    const tasks = [
      makeTask('a', {
        createdAt: '2026-01-10T00:00:00.000Z',
        dueDate: '2026-01-12',
      }),
    ]
    const layout = computeTimelineLayout(tasks, 'day')

    // Should have date columns covering at least Jan 10 through Jan 12
    // plus padding days
    expect(layout.dateColumns.length).toBeGreaterThanOrEqual(3)
    expect(layout.dateColumns[0]).toBeInstanceOf(Date)
  })

  it('calculates totalWidth based on dateColumns and zoom', () => {
    const tasks = [
      makeTask('a', {
        createdAt: '2026-01-10T00:00:00.000Z',
        dueDate: '2026-01-12',
      }),
    ]
    const layout = computeTimelineLayout(tasks, 'day')
    expect(layout.totalWidth).toBe(layout.dateColumns.length * DAY_WIDTH.day)
  })

  it('uses startDate as bar start when present', () => {
    const tasks = [
      makeTask('a', {
        createdAt: '2026-01-10T00:00:00.000Z',
        startDate: '2026-01-05',
        dueDate: '2026-01-15',
      }),
    ]
    const layout = computeTimelineLayout(tasks, 'day')

    expect(layout.taskBars).toHaveLength(1)
    const bar = layout.taskBars[0]
    // 10 days span from Jan 5 to Jan 15
    expect(bar.width).toBe(10 * DAY_WIDTH.day)
  })

  it('falls back to createdAt when no startDate', () => {
    const tasks = [
      makeTask('a', {
        createdAt: '2026-01-10T00:00:00.000Z',
        dueDate: '2026-01-15',
      }),
    ]
    const layout = computeTimelineLayout(tasks, 'day')

    expect(layout.taskBars).toHaveLength(1)
    const bar = layout.taskBars[0]
    // 5 days from Jan 10 to Jan 15
    expect(bar.width).toBe(5 * DAY_WIDTH.day)
  })
})
