import { useMemo } from 'react'
import { useStore } from '../store'
import type { Task, TaskStatus } from '../types'

export function useFilteredTasks(): Task[] {
  const tasks = useStore((s) => s.tasks)
  const filters = useStore((s) => s.filters)

  return useMemo(() => {
    let list = Object.values(tasks)

    if (filters.status !== 'all') {
      list = list.filter((t) => t.status === filters.status)
    }

    if (filters.search.trim()) {
      const query = filters.search.toLowerCase().trim()
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(query) ||
          t.description.toLowerCase().includes(query),
      )
    }

    return list.sort((a, b) => a.sortOrder - b.sortOrder)
  }, [tasks, filters])
}

export function useFilteredTasksByStatus(status: TaskStatus): Task[] {
  const filtered = useFilteredTasks()
  return useMemo(() => filtered.filter((t) => t.status === status), [filtered, status])
}
