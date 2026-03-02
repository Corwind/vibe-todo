import { describe, it, expect } from 'vitest'
import { compressToEncodedURIComponent } from 'lz-string'
import { encode, decode } from '../lib/shareCodec'
import type { Task } from '../types'

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Test task',
    description: 'A description',
    status: 'todo',
    priority: 2,
    dueDate: '2026-03-15',
    startDate: null,
    dependsOn: [],
    sortOrder: 0,
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
    ...overrides,
  }
}

describe('shareCodec', () => {
  describe('roundtrip encode/decode', () => {
    it('encodes and decodes a single task', () => {
      const tasks = [makeTask()]
      const encoded = encode(tasks)
      const decoded = decode(encoded)

      expect(decoded).not.toBeNull()
      expect(decoded!.tasks).toHaveLength(1)
      expect(decoded!.tasks[0].id).toBe('task-1')
      expect(decoded!.tasks[0].title).toBe('Test task')
      expect(decoded!.tasks[0].description).toBe('A description')
      expect(decoded!.tasks[0].status).toBe('todo')
      expect(decoded!.tasks[0].priority).toBe(2)
      expect(decoded!.tasks[0].dueDate).toBe('2026-03-15')
      expect(decoded!.tasks[0].startDate).toBeNull()
      expect(decoded!.tasks[0].dependsOn).toEqual([])
      expect(decoded!.tasks[0].sortOrder).toBe(0)
    })

    it('encodes and decodes multiple tasks', () => {
      const tasks = [
        makeTask({ id: 'a', title: 'First', sortOrder: 0 }),
        makeTask({ id: 'b', title: 'Second', sortOrder: 1, status: 'in-progress' }),
        makeTask({ id: 'c', title: 'Third', sortOrder: 2, status: 'done', priority: 4 }),
      ]
      const decoded = decode(encode(tasks))

      expect(decoded!.tasks).toHaveLength(3)
      expect(decoded!.tasks[0].title).toBe('First')
      expect(decoded!.tasks[1].status).toBe('in-progress')
      expect(decoded!.tasks[2].priority).toBe(4)
    })

    it('preserves null dueDate', () => {
      const tasks = [makeTask({ dueDate: null })]
      const decoded = decode(encode(tasks))

      expect(decoded!.tasks[0].dueDate).toBeNull()
    })

    it('preserves dependsOn references', () => {
      const tasks = [
        makeTask({ id: 'a', dependsOn: [] }),
        makeTask({ id: 'b', dependsOn: ['a'] }),
      ]
      const decoded = decode(encode(tasks))

      expect(decoded!.tasks[1].dependsOn).toEqual(['a'])
    })

    it('roundtrips startDate', () => {
      const tasks = [makeTask({ startDate: '2026-03-01' })]
      const decoded = decode(encode(tasks))

      expect(decoded!.tasks[0].startDate).toBe('2026-03-01')
    })
  })

  describe('v2 encode/decode', () => {
    it('roundtrips with statuses, viewMode, theme, and columns', () => {
      const tasks = [makeTask()]
      const statuses = [
        { id: 'todo', label: 'To Do', color: '#94a3b8', isDefault: true },
        { id: 'custom', label: 'Review', color: '#a78bfa' },
      ]
      const columns = [
        { id: 'col-1', title: 'To Do', status: 'todo', taskIds: ['task-1'] },
        { id: 'col-2', title: 'Review', status: 'custom', taskIds: [] },
      ]
      const encoded = encode(tasks, {
        statuses,
        viewMode: 'board',
        theme: 'dark',
        columns,
      })

      const decoded = decode(encoded)
      expect(decoded).not.toBeNull()
      expect(decoded!.tasks).toHaveLength(1)
      expect(decoded!.statuses).toHaveLength(2)
      expect(decoded!.statuses![0].label).toBe('To Do')
      expect(decoded!.statuses![1].color).toBe('#a78bfa')
      expect(decoded!.viewMode).toBe('board')
      expect(decoded!.theme).toBe('dark')
      expect(decoded!.columns).toHaveLength(2)
      expect(decoded!.columns![0].title).toBe('To Do')
      expect(decoded!.columns![0].taskIds).toEqual(['task-1'])
    })

    it('v1 decode returns only tasks (backward compat)', () => {
      // Encode as v1 (no options)
      const tasks = [makeTask()]
      const encoded = encode(tasks)
      const decoded = decode(encoded)

      expect(decoded!.tasks).toHaveLength(1)
      expect(decoded!.statuses).toBeUndefined()
      expect(decoded!.viewMode).toBeUndefined()
      expect(decoded!.columns).toBeUndefined()
    })

    it('roundtrips createdAt through share codec', () => {
      const tasks = [makeTask({ createdAt: '2026-01-15T10:00:00Z' })]
      const decoded = decode(encode(tasks))

      expect(decoded!.tasks[0].createdAt).toBe('2026-01-15T10:00:00Z')
    })

    it('roundtrips isDefault through status share codec', () => {
      const tasks = [makeTask()]
      const statuses = [
        { id: 'todo', label: 'To Do', color: '#94a3b8', isDefault: true },
        { id: 'custom', label: 'Review', color: '#a78bfa' },
      ]
      const decoded = decode(encode(tasks, { statuses }))

      expect(decoded!.statuses![0].isDefault).toBe(true)
      expect(decoded!.statuses![1].isDefault).toBe(false)
    })
  })

  describe('encode output', () => {
    it('returns a non-empty string', () => {
      const encoded = encode([makeTask()])
      expect(typeof encoded).toBe('string')
      expect(encoded.length).toBeGreaterThan(0)
    })

    it('survives URL round-trip via encodeURIComponent/decodeURIComponent', () => {
      const encoded = encode([makeTask()])
      const urlSafe = encodeURIComponent(encoded)
      const restored = decodeURIComponent(urlSafe)
      const decoded = decode(restored)

      expect(decoded).not.toBeNull()
      expect(decoded!.tasks[0].title).toBe('Test task')
    })
  })

  describe('empty input', () => {
    it('encodes and decodes an empty task array', () => {
      const decoded = decode(encode([]))
      expect(decoded!.tasks).toEqual([])
    })
  })

  describe('corrupted data', () => {
    it('returns null for empty string', () => {
      expect(decode('')).toBeNull()
    })

    it('returns null for random garbage', () => {
      expect(decode('not-valid-data-at-all')).toBeNull()
    })

    it('returns null for valid lz-string but invalid payload', () => {
      const compressed = compressToEncodedURIComponent('{"not":"a valid payload"}')
      expect(decode(compressed)).toBeNull()
    })

    it('returns null for wrong version', () => {
      const payload = JSON.stringify({ v: 99, tasks: [] })
      const compressed = compressToEncodedURIComponent(payload)
      expect(decode(compressed)).toBeNull()
    })
  })

  describe('backward compatibility', () => {
    it('decodes v1 payload without startDate', () => {
      // Simulate a v1 payload that has no sd field
      const v1Payload = JSON.stringify({
        v: 1,
        tasks: [{
          i: 'task-old',
          t: 'Old task',
          d: 'desc',
          s: 'todo',
          p: 0,
          dd: null,
          dep: [],
          o: 0,
        }],
      })
      const compressed = compressToEncodedURIComponent(v1Payload)
      const decoded = decode(compressed)

      expect(decoded).not.toBeNull()
      expect(decoded!.tasks[0].startDate).toBeNull()
      expect(decoded!.tasks[0].id).toBe('task-old')
    })

    it('decodes payload without createdAt field, providing fallback', () => {
      const payload = JSON.stringify({
        v: 1,
        tasks: [{
          i: 'task-no-c',
          t: 'No created',
          d: '',
          s: 'todo',
          p: 0,
          dd: null,
          dep: [],
          o: 0,
        }],
      })
      const compressed = compressToEncodedURIComponent(payload)
      const decoded = decode(compressed)

      expect(decoded).not.toBeNull()
      expect(decoded!.tasks[0].createdAt).toBeTruthy()
      expect(decoded!.tasks[0].createdAt.length).toBeGreaterThan(0)
    })
  })
})
