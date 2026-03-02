import { useState, useCallback, useEffect } from 'react'
import {
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
  type CollisionDetection,
  closestCorners,
} from '@dnd-kit/core'
import { useStore } from '../store'
import type { TaskId, ColumnId } from '../types'

/**
 * Custom collision detection that separates column and task droppable pools.
 *
 * Without this, closestCorners evaluates ALL droppable containers together.
 * The dropzone droppables (useDroppable in BoardColumn) sit inside column
 * sortable wrappers, so they're geometrically closer to the pointer during
 * column drag. This causes over.id to resolve to "dropzone-col-xxx" instead
 * of "col-xxx", which the outer SortableContext can't match to its items,
 * breaking visual sorting transforms.
 *
 * Fix: when dragging a column, only consider column sortable droppables.
 * When dragging a task, exclude column sortable droppables (keep task
 * sortables + dropzone droppables for within-column and cross-column movement).
 */
export const collisionDetection: CollisionDetection = (args) => {
  const { active, droppableContainers } = args

  if (active.data.current?.type === 'column') {
    // Column drag: only match against other column sortable droppables
    return closestCorners({
      ...args,
      droppableContainers: droppableContainers.filter(
        (c) => c.data.current?.type === 'column'
      ),
    })
  }

  // Task drag: exclude column sortable droppables, keep tasks + dropzones
  return closestCorners({
    ...args,
    droppableContainers: droppableContainers.filter(
      (c) => c.data.current?.type !== 'column'
    ),
  })
}

export function useBoard() {
  const tasks = useStore((s) => s.tasks)
  const columns = useStore((s) => s.columns)
  const moveTaskToColumn = useStore((s) => s.moveTaskToColumn)
  const reorderInColumn = useStore((s) => s.reorderInColumn)
  const reorderColumns = useStore((s) => s.reorderColumns)
  const updateTask = useStore((s) => s.updateTask)
  const syncColumnsFromTasks = useStore((s) => s.syncColumnsFromTasks)

  const [activeTaskId, setActiveTaskId] = useState<TaskId | null>(null)
  const [activeColumnId, setActiveColumnId] = useState<ColumnId | null>(null)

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

  const resolveColumnId = useCallback(
    (id: string): ColumnId | null => {
      if (id.startsWith('dropzone-')) {
        const colId = id.slice('dropzone-'.length)
        return columns.some((c) => c.id === colId) ? colId : null
      }
      return columns.some((c) => c.id === id) ? id : null
    },
    [columns],
  )

  const onDragStart = useCallback(
    (event: DragStartEvent) => {
      const id = event.active.id as string
      const type = event.active.data.current?.type
      if (type === 'column') {
        setActiveColumnId(id)
        setActiveTaskId(null)
      } else {
        setActiveTaskId(id as TaskId)
        setActiveColumnId(null)
      }
    },
    [],
  )

  const onDragOver = useCallback(
    (event: DragOverEvent) => {
      // Skip cross-column task movement logic when dragging a column
      if (activeColumnId) return

      const { active, over } = event
      if (!over) return

      const activeId = active.id as TaskId
      const overId = over.id as string

      const activeColId = findColumnByTaskId(activeId)
      if (!activeColId) return

      // Determine target column: either the task's column or the column/dropzone itself
      let overColumnId: ColumnId | null = findColumnByTaskId(overId)
      if (!overColumnId) {
        overColumnId = resolveColumnId(overId)
      }
      if (!overColumnId || activeColId === overColumnId) return

      // Moving between columns during drag-over for visual feedback
      const overColumn = columns.find((c) => c.id === overColumnId)
      if (!overColumn) return

      const overIndex = overColumn.taskIds.indexOf(overId)
      const newIndex = overIndex >= 0 ? overIndex : overColumn.taskIds.length

      moveTaskToColumn(activeId, activeColId, overColumnId, newIndex)
    },
    [activeColumnId, columns, findColumnByTaskId, resolveColumnId, moveTaskToColumn],
  )

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event

      // Handle column reorder
      if (activeColumnId) {
        setActiveColumnId(null)
        if (!over) return

        const overId = over.id as string
        // Resolve overId — it may be a column ID or a dropzone-prefixed ID
        const resolvedOverColId = resolveColumnId(overId)
        if (resolvedOverColId && activeColumnId !== resolvedOverColId) {
          const fromIndex = columns.findIndex((c) => c.id === activeColumnId)
          const toIndex = columns.findIndex((c) => c.id === resolvedOverColId)
          if (fromIndex !== -1 && toIndex !== -1) {
            reorderColumns(fromIndex, toIndex)
          }
        }
        return
      }

      // Handle task reorder / move
      setActiveTaskId(null)

      if (!over) return

      const activeId = active.id as TaskId
      const overId = over.id as string

      const activeColId = findColumnByTaskId(activeId)
      if (!activeColId) return

      // Check if over is a column, dropzone, or task
      let overColumnId: ColumnId | null = findColumnByTaskId(overId)
      if (!overColumnId) {
        overColumnId = resolveColumnId(overId)
      }

      if (!overColumnId) return

      const column = columns.find((c) => c.id === activeColId)
      if (!column) return

      // Reorder within the same column
      if (activeColId === overColumnId) {
        const oldIndex = column.taskIds.indexOf(activeId)
        const newIndex = column.taskIds.indexOf(overId)
        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
          reorderInColumn(activeColId, oldIndex, newIndex)
        }
      }

      // Sync task status with the column it landed in
      const targetColumn = columns.find((c) => c.id === activeColId)
      if (targetColumn) {
        const task = tasks[activeId]
        if (task && task.status !== targetColumn.status) {
          updateTask(activeId, { status: targetColumn.status })
        }
      }
    },
    [activeColumnId, columns, findColumnByTaskId, resolveColumnId, reorderColumns, reorderInColumn, updateTask, tasks],
  )

  const activeTask = activeTaskId ? tasks[activeTaskId] : null
  const activeColumn = activeColumnId ? columns.find((c) => c.id === activeColumnId) ?? null : null

  return {
    columns,
    tasks,
    activeTask,
    activeTaskId,
    activeColumn,
    activeColumnId,
    onDragStart,
    onDragOver,
    onDragEnd,
    collisionDetection,
  }
}
