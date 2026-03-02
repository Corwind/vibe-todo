import { useCallback } from 'react'
import { useStore } from '../store'
import type { Task, TaskId, TaskPriority, StatusId } from '../types'

export function useTasks() {
  const tasks = useStore((s) => s.tasks)
  const addTask = useStore((s) => s.addTask)
  const updateTask = useStore((s) => s.updateTask)
  const deleteTask = useStore((s) => s.deleteTask)
  const reorderTask = useStore((s) => s.reorderTask)

  const allTasks = Object.values(tasks)

  const getTask = useCallback(
    (id: TaskId): Task | undefined => tasks[id],
    [tasks],
  )

  const createTask = useCallback(
    (title: string, description?: string) => addTask(title, description),
    [addTask],
  )

  const editTask = useCallback(
    (id: TaskId, updates: Partial<Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'startDate' | 'dependsOn'>>) =>
      updateTask(id, updates),
    [updateTask],
  )

  const removeTask = useCallback(
    (id: TaskId) => deleteTask(id),
    [deleteTask],
  )

  const setTaskOrder = useCallback(
    (id: TaskId, order: number) => reorderTask(id, order),
    [reorderTask],
  )

  const getTasksByStatus = useCallback(
    (status: StatusId) =>
      allTasks.filter((t) => t.status === status).sort((a, b) => a.sortOrder - b.sortOrder),
    [allTasks],
  )

  const getTasksByPriority = useCallback(
    (priority: TaskPriority) => allTasks.filter((t) => t.priority === priority),
    [allTasks],
  )

  return {
    tasks,
    allTasks,
    getTask,
    createTask,
    editTask,
    removeTask,
    setTaskOrder,
    getTasksByStatus,
    getTasksByPriority,
  }
}
