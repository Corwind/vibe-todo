import { useStore } from '../store'
import type {
  Task,
  BoardColumn,
  StatusDefinition,
  ViewMode,
  ThemeName,
} from '../types'
import { apiGetState, apiPutState, ApiError } from './api'
import { hydrateStore } from './hydration'
import { useToast } from '../hooks/useToast'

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
 * Build the export payload from the backend's snapshot.  Goes through the
 * server (not the local store) so the exported data matches what the
 * persisted state actually is.  Falls back to the in-memory store on
 * network failure so users can still recover their data offline.
 */
export async function buildExportData(): Promise<ExportData> {
  try {
    const snapshot = await apiGetState()
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      tasks: snapshot.tasks,
      columns: snapshot.columns,
      statuses: snapshot.statuses,
      viewMode: snapshot.viewMode,
      theme: snapshot.theme,
    }
  } catch (err) {
    if (err instanceof ApiError) {
      useToast.getState().show(err.message, 'error')
    }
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
}

/**
 * Export the current backend state as a JSON file download.
 */
export async function exportToJson(): Promise<void> {
  const data = await buildExportData()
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
 * Validate, push to the server, then re-hydrate the store from the server.
 * Client-side validation surfaces user-friendly errors before the network
 * round-trip; server validation errors are forwarded as a toast.
 */
export async function importFromJson(
  file: File,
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

  try {
    await apiPutState({
      tasks: typed.tasks,
      columns: typed.columns,
      statuses: typed.statuses,
      viewMode: typed.viewMode,
      theme: typed.theme,
    })
  } catch (err) {
    const message = err instanceof ApiError ? err.message : 'Failed to import data.'
    useToast.getState().show(message, 'error')
    return { success: false, error: message }
  }

  try {
    await hydrateStore()
  } catch (err) {
    const message = err instanceof ApiError ? err.message : 'Failed to reload data after import.'
    useToast.getState().show(message, 'error')
    return { success: false, error: message }
  }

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
