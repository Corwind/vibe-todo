import type { Task, TaskId } from '../types'

/**
 * Detects whether the dependency chain starting at `startId` contains a cycle
 * using iterative DFS.
 */
export function hasCycle(
  startId: TaskId,
  tasks: Record<TaskId, Task>
): boolean {
  const task = tasks[startId]
  if (!task) return false

  const visited = new Set<TaskId>()
  const stack = [...task.dependsOn]

  while (stack.length > 0) {
    const current = stack.pop()!
    if (current === startId) return true
    if (visited.has(current)) continue
    visited.add(current)

    const dep = tasks[current]
    if (dep) {
      for (const next of dep.dependsOn) {
        stack.push(next)
      }
    }
  }

  return false
}

/**
 * Returns tasks sorted in topological order (dependencies first).
 * Tasks involved in cycles are appended at the end.
 */
export function topologicalSort(
  tasks: Record<TaskId, Task>
): Task[] {
  const allTasks = Object.values(tasks)
  if (allTasks.length === 0) return []

  // Build in-degree map (only counting edges to tasks that exist)
  const inDegree = new Map<TaskId, number>()
  for (const task of allTasks) {
    if (!inDegree.has(task.id)) inDegree.set(task.id, 0)
    for (const depId of task.dependsOn) {
      if (tasks[depId]) {
        inDegree.set(task.id, (inDegree.get(task.id) ?? 0) + 1)
      }
    }
  }

  // Kahn's algorithm
  const queue: TaskId[] = []
  for (const [id, deg] of inDegree) {
    if (deg === 0) queue.push(id)
  }

  const result: Task[] = []
  while (queue.length > 0) {
    const id = queue.shift()!
    result.push(tasks[id])

    // For each task that depends on `id`, decrement in-degree
    for (const task of allTasks) {
      if (task.dependsOn.includes(id) && tasks[task.id]) {
        const newDeg = (inDegree.get(task.id) ?? 1) - 1
        inDegree.set(task.id, newDeg)
        if (newDeg === 0) queue.push(task.id)
      }
    }
  }

  // Append any remaining tasks (involved in cycles)
  const resultIds = new Set(result.map((t) => t.id))
  for (const task of allTasks) {
    if (!resultIds.has(task.id)) {
      result.push(task)
    }
  }

  return result
}
