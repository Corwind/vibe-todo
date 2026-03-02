import { useStore } from '../store'
import type {
  Task,
  BoardColumn,
  StatusDefinition,
  ViewMode,
  ThemeName,
} from '../types'

export interface ExportData {
  version: 1
  exportedAt: string
  tasks: Record<string, Task>
  columns: BoardColumn[]
  statuses: StatusDefinition[]
  viewMode: ViewMode
  theme: ThemeName
}

const VALID_VIEW_MODES: ViewMode[] = ['list', 'board', 'timeline']
const VALID_THEMES: ThemeName[] = ['light', 'dark', 'ocean', 'forest', 'sunset']

/**
 * Build the export data object from the current store state.
 * Exposed separately from exportToJson so it can be tested without DOM APIs.
 */
export function buildExportData(): ExportData {
  const state = useStore.getState()

  // Ensure columns are in sync before exporting
  state.syncColumnsFromTasks()

  const { tasks, columns, statuses, viewMode, theme } = useStore.getState()

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks,
    columns,
    statuses,
    viewMode,
    theme,
  }
}

/**
 * Export the current store state as a JSON file download.
 * Creates a temporary anchor element to trigger the browser download.
 */
export function exportToJson(): void {
  const data = buildExportData()
  const json = JSON.stringify(data, null, 2)
  const blob = new Blob([json], { type: 'application/json' })

  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const filename = `vibe-todo-export-${yyyy}-${mm}-${dd}.json`

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

/**
 * Validate and import a JSON file into the store.
 * Returns a result object indicating success or failure with an error message.
 */
export async function importFromJson(
  file: File
): Promise<{ success: boolean; error?: string }> {
  let raw: string
  try {
    raw = await file.text()
  } catch {
    return { success: false, error: 'Failed to read file.' }
  }

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { success: false, error: 'Invalid JSON file.' }
  }

  const validationError = validateExportData(data)
  if (validationError) {
    return { success: false, error: validationError }
  }

  const typed = data as ExportData

  useStore.setState({
    tasks: typed.tasks,
    columns: typed.columns,
    statuses: typed.statuses,
    viewMode: typed.viewMode,
    theme: typed.theme,
  })

  useStore.getState().syncColumnsFromTasks()

  return { success: true }
}

function validateExportData(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) {
    return 'Invalid export data: expected an object.'
  }

  const obj = data as Record<string, unknown>

  // Version
  if (obj.version !== 1) {
    return 'Invalid or unsupported version. Expected version 1.'
  }

  // Tasks
  if (typeof obj.tasks !== 'object' || obj.tasks === null || Array.isArray(obj.tasks)) {
    return 'Invalid tasks: expected a non-null object.'
  }

  const tasks = obj.tasks as Record<string, unknown>
  for (const [key, value] of Object.entries(tasks)) {
    const taskError = validateTask(key, value)
    if (taskError) return taskError
  }

  // Columns
  if (!Array.isArray(obj.columns)) {
    return 'Invalid columns: expected an array.'
  }

  for (const col of obj.columns) {
    const colError = validateColumn(col)
    if (colError) return colError
  }

  // Statuses
  if (!Array.isArray(obj.statuses) || obj.statuses.length < 1) {
    return 'Invalid statuses: expected a non-empty array.'
  }

  for (const status of obj.statuses) {
    const statusError = validateStatus(status)
    if (statusError) return statusError
  }

  // ViewMode
  if (!VALID_VIEW_MODES.includes(obj.viewMode as ViewMode)) {
    return `Invalid viewMode: expected one of ${VALID_VIEW_MODES.join(', ')}.`
  }

  // Theme
  if (!VALID_THEMES.includes(obj.theme as ThemeName)) {
    return `Invalid theme: expected one of ${VALID_THEMES.join(', ')}.`
  }

  return null
}

function validateTask(key: string, value: unknown): string | null {
  if (typeof value !== 'object' || value === null) {
    return `Invalid task at key "${key}": expected an object.`
  }

  const task = value as Record<string, unknown>

  if (typeof task.id !== 'string' || task.id.length === 0) {
    return `Invalid task at key "${key}": missing or invalid "id".`
  }

  if (typeof task.title !== 'string') {
    return `Invalid task at key "${key}": missing or invalid "title".`
  }

  if (typeof task.status !== 'string') {
    return `Invalid task at key "${key}": missing or invalid "status".`
  }

  if (typeof task.priority !== 'number') {
    return `Invalid task at key "${key}": missing or invalid "priority".`
  }

  return null
}

function validateColumn(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) {
    return 'Invalid column: expected an object.'
  }

  const col = value as Record<string, unknown>

  if (typeof col.id !== 'string' || col.id.length === 0) {
    return 'Invalid column: missing or invalid "id".'
  }

  if (typeof col.title !== 'string') {
    return 'Invalid column: missing or invalid "title".'
  }

  if (typeof col.status !== 'string') {
    return 'Invalid column: missing or invalid "status".'
  }

  if (!Array.isArray(col.taskIds)) {
    return 'Invalid column: "taskIds" must be an array.'
  }

  return null
}

function validateStatus(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) {
    return 'Invalid status: expected an object.'
  }

  const status = value as Record<string, unknown>

  if (typeof status.id !== 'string' || status.id.length === 0) {
    return 'Invalid status: missing or invalid "id".'
  }

  if (typeof status.label !== 'string') {
    return 'Invalid status: missing or invalid "label".'
  }

  if (typeof status.color !== 'string') {
    return 'Invalid status: missing or invalid "color".'
  }

  return null
}
