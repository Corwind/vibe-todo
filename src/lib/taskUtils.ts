import type { Task, TaskId } from '../types'

/**
 * Check if adding dependencyId as a dependency of taskId would create a cycle.
 * Returns true if a cycle would be created.
 */
export function hasCyclicDependency(
  taskId: TaskId,
  dependencyId: TaskId,
  tasks: Record<TaskId, Task>,
): boolean {
  if (taskId === dependencyId) return true

  const visited = new Set<TaskId>()
  const stack = [dependencyId]

  while (stack.length > 0) {
    const current = stack.pop()!
    if (visited.has(current)) continue
    visited.add(current)

    const task = tasks[current]
    if (!task) continue

    for (const depId of task.dependsOn) {
      if (depId === taskId) return true
      stack.push(depId)
    }
  }

  return false
}

/**
 * Get the full transitive dependency chain for a task.
 * Returns all tasks that the given task depends on, directly or transitively.
 */
export function getTaskChain(
  taskId: TaskId,
  tasks: Record<TaskId, Task>,
): Task[] {
  const result: Task[] = []
  const visited = new Set<TaskId>()
  const task = tasks[taskId]
  if (!task) return result

  const stack = [...task.dependsOn]

  while (stack.length > 0) {
    const current = stack.pop()!
    if (visited.has(current)) continue
    visited.add(current)

    const dep = tasks[current]
    if (!dep) continue

    result.push(dep)
    stack.push(...dep.dependsOn)
  }

  return result
}

/**
 * Sort tasks by priority descending (highest priority first).
 * Stable sort: preserves relative order for equal priorities.
 */
export function sortByPriority(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => b.priority - a.priority)
}
