import { useState, useCallback, useEffect } from 'react'
import {
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
  closestCorners,
} from '@dnd-kit/core'
import { useStore } from '../store'
import type { TaskId, ColumnId } from '../types'

export const collisionDetection = closestCorners

export function useBoard() {
  const tasks = useStore((s) => s.tasks)
  const columns = useStore((s) => s.columns)
  const moveTaskToColumn = useStore((s) => s.moveTaskToColumn)
  const reorderInColumn = useStore((s) => s.reorderInColumn)
  const updateTask = useStore((s) => s.updateTask)
  const syncColumnsFromTasks = useStore((s) => s.syncColumnsFromTasks)

  const [activeTaskId, setActiveTaskId] = useState<TaskId | null>(null)

  useEffect(() => {
    syncColumnsFromTasks()
  }, [tasks, syncColumnsFromTasks])

  const findColumnByTaskId = useCallback(
    (taskId: TaskId): ColumnId | null => {
      for (const col of columns) {
        if (col.taskIds.includes(taskId)) return col.id
      }
      return null
    },
    [columns],
  )

  const onDragStart = useCallback((event: DragStartEvent) => {
    setActiveTaskId(event.active.id as TaskId)
  }, [])

  const onDragOver = useCallback(
    (event: DragOverEvent) => {
      const { active, over } = event
      if (!over) return

      const activeId = active.id as TaskId
      const overId = over.id as string

      const activeColumnId = findColumnByTaskId(activeId)
      if (!activeColumnId) return

      // Determine target column: either the task's column or the column itself
      let overColumnId: ColumnId | null = findColumnByTaskId(overId)
      if (!overColumnId) {
        // overId might be a column id
        const isColumn = columns.some((c) => c.id === overId)
        if (isColumn) overColumnId = overId
      }
      if (!overColumnId || activeColumnId === overColumnId) return

      // Moving between columns during drag-over for visual feedback
      const overColumn = columns.find((c) => c.id === overColumnId)
      if (!overColumn) return

      const overIndex = overColumn.taskIds.indexOf(overId)
      const newIndex = overIndex >= 0 ? overIndex : overColumn.taskIds.length

      moveTaskToColumn(activeId, activeColumnId, overColumnId, newIndex)
    },
    [columns, findColumnByTaskId, moveTaskToColumn],
  )

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      setActiveTaskId(null)

      if (!over) return

      const activeId = active.id as TaskId
      const overId = over.id as string

      const activeColumnId = findColumnByTaskId(activeId)
      if (!activeColumnId) return

      // Check if over is a column or a task
      let overColumnId: ColumnId | null = findColumnByTaskId(overId)
      if (!overColumnId) {
        const isColumn = columns.some((c) => c.id === overId)
        if (isColumn) overColumnId = overId
      }

      if (!overColumnId) return

      const column = columns.find((c) => c.id === activeColumnId)
      if (!column) return

      // Reorder within the same column
      if (activeColumnId === overColumnId) {
        const oldIndex = column.taskIds.indexOf(activeId)
        const newIndex = column.taskIds.indexOf(overId)
        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
          reorderInColumn(activeColumnId, oldIndex, newIndex)
        }
      }

      // Sync task status with the column it landed in
      const targetColumn = columns.find((c) => c.id === activeColumnId)
      if (targetColumn) {
        const task = tasks[activeId]
        if (task && task.status !== targetColumn.status) {
          updateTask(activeId, { status: targetColumn.status })
        }
      }
    },
    [columns, findColumnByTaskId, reorderInColumn, updateTask, tasks],
  )

  const activeTask = activeTaskId ? tasks[activeTaskId] : null

  return {
    columns,
    tasks,
    activeTask,
    activeTaskId,
    onDragStart,
    onDragOver,
    onDragEnd,
    collisionDetection,
  }
}
