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
      expect(decoded).toHaveLength(1)
      expect(decoded![0].id).toBe('task-1')
      expect(decoded![0].title).toBe('Test task')
      expect(decoded![0].description).toBe('A description')
      expect(decoded![0].status).toBe('todo')
      expect(decoded![0].priority).toBe(2)
      expect(decoded![0].dueDate).toBe('2026-03-15')
      expect(decoded![0].dependsOn).toEqual([])
      expect(decoded![0].sortOrder).toBe(0)
    })

    it('encodes and decodes multiple tasks', () => {
      const tasks = [
        makeTask({ id: 'a', title: 'First', sortOrder: 0 }),
        makeTask({ id: 'b', title: 'Second', sortOrder: 1, status: 'in-progress' }),
        makeTask({ id: 'c', title: 'Third', sortOrder: 2, status: 'done', priority: 4 }),
      ]
      const decoded = decode(encode(tasks))

      expect(decoded).toHaveLength(3)
      expect(decoded![0].title).toBe('First')
      expect(decoded![1].status).toBe('in-progress')
      expect(decoded![2].priority).toBe(4)
    })

    it('preserves null dueDate', () => {
      const tasks = [makeTask({ dueDate: null })]
      const decoded = decode(encode(tasks))

      expect(decoded![0].dueDate).toBeNull()
    })

    it('preserves dependsOn references', () => {
      const tasks = [
        makeTask({ id: 'a', dependsOn: [] }),
        makeTask({ id: 'b', dependsOn: ['a'] }),
      ]
      const decoded = decode(encode(tasks))

      expect(decoded![1].dependsOn).toEqual(['a'])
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
      expect(decoded![0].title).toBe('Test task')
    })
  })

  describe('empty input', () => {
    it('encodes and decodes an empty task array', () => {
      const decoded = decode(encode([]))
      expect(decoded).toEqual([])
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
})
