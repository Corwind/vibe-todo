import { describe, it, expect } from 'vitest'
import { hasCycle, topologicalSort } from '../lib/graphUtils'
import type { Task } from '../types'

function makeTask(id: string, dependsOn: string[] = []): Task {
  return {
    id,
    title: `Task ${id}`,
    description: '',
    status: 'todo',
    priority: 0,
    dueDate: null,
    startDate: null,
    dependsOn,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function tasksMap(tasks: Task[]): Record<string, Task> {
  return Object.fromEntries(tasks.map((t) => [t.id, t]))
}

describe('hasCycle', () => {
  it('returns false for no dependencies', () => {
    const tasks = tasksMap([makeTask('a'), makeTask('b')])
    expect(hasCycle('a', tasks)).toBe(false)
  })

  it('returns false for a linear chain A -> B -> C', () => {
    const tasks = tasksMap([
      makeTask('a', ['b']),
      makeTask('b', ['c']),
      makeTask('c'),
    ])
    expect(hasCycle('a', tasks)).toBe(false)
    expect(hasCycle('b', tasks)).toBe(false)
  })

  it('detects a simple cycle A -> B -> A', () => {
    const tasks = tasksMap([
      makeTask('a', ['b']),
      makeTask('b', ['a']),
    ])
    expect(hasCycle('a', tasks)).toBe(true)
    expect(hasCycle('b', tasks)).toBe(true)
  })

  it('detects a longer cycle A -> B -> C -> A', () => {
    const tasks = tasksMap([
      makeTask('a', ['b']),
      makeTask('b', ['c']),
      makeTask('c', ['a']),
    ])
    expect(hasCycle('a', tasks)).toBe(true)
  })

  it('detects a self-referencing task', () => {
    const tasks = tasksMap([makeTask('a', ['a'])])
    expect(hasCycle('a', tasks)).toBe(true)
  })

  it('handles missing dependency references gracefully', () => {
    const tasks = tasksMap([makeTask('a', ['nonexistent'])])
    expect(hasCycle('a', tasks)).toBe(false)
  })

  it('returns false when task does not exist', () => {
    const tasks = tasksMap([makeTask('a')])
    expect(hasCycle('missing', tasks)).toBe(false)
  })
})

describe('topologicalSort', () => {
  it('returns tasks in dependency order', () => {
    const tasks = tasksMap([
      makeTask('a', ['b']),
      makeTask('b', ['c']),
      makeTask('c'),
    ])
    const sorted = topologicalSort(tasks)
    const ids = sorted.map((t) => t.id)
    expect(ids.indexOf('c')).toBeLessThan(ids.indexOf('b'))
    expect(ids.indexOf('b')).toBeLessThan(ids.indexOf('a'))
  })

  it('returns all tasks even without dependencies', () => {
    const tasks = tasksMap([makeTask('a'), makeTask('b'), makeTask('c')])
    const sorted = topologicalSort(tasks)
    expect(sorted).toHaveLength(3)
  })

  it('handles empty input', () => {
    expect(topologicalSort({})).toEqual([])
  })

  it('still returns all tasks when cycles exist', () => {
    const tasks = tasksMap([
      makeTask('a', ['b']),
      makeTask('b', ['a']),
      makeTask('c'),
    ])
    const sorted = topologicalSort(tasks)
    expect(sorted).toHaveLength(3)
  })

  it('handles diamond dependencies', () => {
    // d depends on b and c; b and c depend on a
    const tasks = tasksMap([
      makeTask('d', ['b', 'c']),
      makeTask('b', ['a']),
      makeTask('c', ['a']),
      makeTask('a'),
    ])
    const sorted = topologicalSort(tasks)
    const ids = sorted.map((t) => t.id)
    expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('b'))
    expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('c'))
    expect(ids.indexOf('b')).toBeLessThan(ids.indexOf('d'))
    expect(ids.indexOf('c')).toBeLessThan(ids.indexOf('d'))
  })
})
