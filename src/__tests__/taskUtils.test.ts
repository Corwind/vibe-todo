import { describe, it, expect } from 'vitest'
import type { Task, TaskId } from '../types'
import { hasCyclicDependency, getTaskChain, sortByPriority } from '../lib/taskUtils'

function makeTask(overrides: Partial<Task> & { id: TaskId }): Task {
  return {
    title: 'Task',
    description: '',
    status: 'todo',
    priority: 0,
    dueDate: null,
    startDate: null,
    dependsOn: [],
    sortOrder: 0,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('hasCyclicDependency', () => {
  it('returns false when there are no dependencies', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a' }),
      b: makeTask({ id: 'b' }),
    }
    expect(hasCyclicDependency('a', 'b', tasks)).toBe(false)
  })

  it('returns true for direct self-reference', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a' }),
    }
    expect(hasCyclicDependency('a', 'a', tasks)).toBe(true)
  })

  it('returns true for simple A -> B -> A cycle', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a', dependsOn: ['b'] }),
      b: makeTask({ id: 'b' }),
    }
    // Adding b -> a would create a cycle since a already depends on b
    expect(hasCyclicDependency('b', 'a', tasks)).toBe(true)
  })

  it('returns true for transitive cycle A -> B -> C -> A', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a', dependsOn: ['b'] }),
      b: makeTask({ id: 'b', dependsOn: ['c'] }),
      c: makeTask({ id: 'c' }),
    }
    // Adding c -> a would create cycle: a -> b -> c -> a
    expect(hasCyclicDependency('c', 'a', tasks)).toBe(true)
  })

  it('returns false when no cycle would be created', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a' }),
      b: makeTask({ id: 'b', dependsOn: ['a'] }),
      c: makeTask({ id: 'c' }),
    }
    // Adding c -> a is fine, no cycle
    expect(hasCyclicDependency('c', 'a', tasks)).toBe(false)
  })

  it('handles missing task IDs gracefully', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a' }),
    }
    expect(hasCyclicDependency('a', 'nonexistent', tasks)).toBe(false)
  })
})

describe('getTaskChain', () => {
  it('returns empty array for task with no dependencies', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a' }),
    }
    expect(getTaskChain('a', tasks)).toEqual([])
  })

  it('returns direct dependencies', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a', dependsOn: ['b'] }),
      b: makeTask({ id: 'b' }),
    }
    const chain = getTaskChain('a', tasks)
    expect(chain).toHaveLength(1)
    expect(chain[0].id).toBe('b')
  })

  it('returns transitive dependencies', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a', dependsOn: ['b'] }),
      b: makeTask({ id: 'b', dependsOn: ['c'] }),
      c: makeTask({ id: 'c' }),
    }
    const chain = getTaskChain('a', tasks)
    expect(chain).toHaveLength(2)
    const ids = chain.map((t) => t.id)
    expect(ids).toContain('b')
    expect(ids).toContain('c')
  })

  it('handles missing dependency gracefully', () => {
    const tasks: Record<TaskId, Task> = {
      a: makeTask({ id: 'a', dependsOn: ['missing'] }),
    }
    expect(getTaskChain('a', tasks)).toEqual([])
  })
})

describe('sortByPriority', () => {
  it('sorts tasks by priority descending (highest first)', () => {
    const tasks = [
      makeTask({ id: 'low', priority: 1 }),
      makeTask({ id: 'urgent', priority: 4 }),
      makeTask({ id: 'med', priority: 2 }),
    ]
    const sorted = sortByPriority(tasks)
    expect(sorted.map((t) => t.id)).toEqual(['urgent', 'med', 'low'])
  })

  it('preserves order for equal priorities', () => {
    const tasks = [
      makeTask({ id: 'first', priority: 2, sortOrder: 0 }),
      makeTask({ id: 'second', priority: 2, sortOrder: 1 }),
    ]
    const sorted = sortByPriority(tasks)
    expect(sorted.map((t) => t.id)).toEqual(['first', 'second'])
  })

  it('returns empty array for empty input', () => {
    expect(sortByPriority([])).toEqual([])
  })
})
