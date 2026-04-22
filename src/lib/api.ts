// Typed fetch wrappers for the Go backend REST API.
//
// Each function takes domain types, returns domain types, and throws an
// `ApiError` on any non-2xx response.  The base URL is taken from
// `import.meta.env.VITE_API_BASE` so dev (Vite proxy on the same origin) and
// production (single Go binary) both work without code changes.
//
// The wire format mirrors `BACKEND_PLAN.md` "REST API" + the snapshot DTO
// from Dev-4: `tasks` is an ARRAY on the wire, `viewMode`/`theme` live under
// `settings`.  apiGetState() converts the array to a `Record<TaskId, Task>`
// before returning so the Zustand store does not need to know about the wire
// shape.

import type {
  Task,
  TaskId,
  TaskPriority,
  BoardColumn,
  ColumnId,
  StatusDefinition,
  StatusId,
  ViewMode,
  ThemeName,
} from '../types'

// VITE_API_BASE lets ops/dev override the API origin.  Empty string means
// "same origin" — which is what we want both behind the Vite dev proxy and
// when the SPA is served by the embedded binary.
const BASE: string =
  (import.meta.env?.VITE_API_BASE as string | undefined) ?? ''

export class ApiError extends Error {
  code: string
  status: number
  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string }
}

async function parseError(res: Response): Promise<ApiError> {
  let code = 'internal_error'
  let message = `HTTP ${res.status}`
  try {
    const body = (await res.json()) as ErrorBody
    if (body.error?.code) code = body.error.code
    if (body.error?.message) message = body.error.message
  } catch {
    // Body wasn't JSON — keep the default message.
  }
  return new ApiError(code, message, res.status)
}

interface RequestOptions {
  method?: string
  body?: unknown
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  }
  const res = await fetch(`${BASE}${path}`, init)
  if (!res.ok) {
    throw await parseError(res)
  }
  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

// --- Snapshot ---

// SnapshotState is the in-store shape returned by apiGetState (tasks
// re-indexed under their id).  apiPutState accepts the same shape.
export interface SnapshotState {
  tasks: Record<TaskId, Task>
  columns: BoardColumn[]
  statuses: StatusDefinition[]
  viewMode: ViewMode
  theme: ThemeName
}

// snapshotWire is the wire format (`tasks` is an array, settings nested).
interface SnapshotWire {
  version?: number
  exportedAt?: string
  tasks: Task[]
  columns: BoardColumn[]
  statuses: StatusDefinition[]
  settings: { viewMode: ViewMode; theme: ThemeName }
}

export async function apiGetState(): Promise<SnapshotState> {
  const wire = await request<SnapshotWire>('/api/state')
  const tasks: Record<TaskId, Task> = {}
  for (const t of wire.tasks ?? []) {
    tasks[t.id] = t
  }
  return {
    tasks,
    columns: wire.columns ?? [],
    statuses: wire.statuses ?? [],
    viewMode: wire.settings?.viewMode ?? 'list',
    theme: wire.settings?.theme ?? 'light',
  }
}

export async function apiPutState(state: SnapshotState): Promise<void> {
  const body: SnapshotWire = {
    tasks: Object.values(state.tasks),
    columns: state.columns,
    statuses: state.statuses,
    settings: { viewMode: state.viewMode, theme: state.theme },
  }
  await request<void>('/api/state', { method: 'PUT', body })
}

// --- Tasks ---

export interface CreateTaskInput {
  title: string
  description?: string
  status?: StatusId
  priority?: TaskPriority
  dueDate?: string | null
  startDate?: string | null
  dependsOn?: TaskId[]
  // Optional client-side hint id.  The Go backend ignores this field (it
  // assigns its own id); the test fetch stub echoes it back so optimistic
  // local state can stay keyed under the same id throughout a test.
  id?: TaskId
}

export async function apiCreateTask(input: CreateTaskInput): Promise<Task> {
  return request<Task>('/api/tasks', { method: 'POST', body: input })
}

export type PatchTaskInput = Partial<
  Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'startDate' | 'dependsOn'>
>

export async function apiPatchTask(id: TaskId, patch: PatchTaskInput): Promise<Task> {
  return request<Task>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch })
}

export async function apiDeleteTask(id: TaskId): Promise<void> {
  await request<void>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function apiReorderTask(id: TaskId, sortOrder: number): Promise<Task> {
  return request<Task>(`/api/tasks/${encodeURIComponent(id)}/reorder`, {
    method: 'POST',
    body: { sortOrder },
  })
}

// --- Statuses ---

export interface CreatedStatus {
  status: StatusDefinition
  column: BoardColumn
}

export async function apiCreateStatus(label: string, color: string): Promise<CreatedStatus> {
  return request<CreatedStatus>('/api/statuses', {
    method: 'POST',
    body: { label, color },
  })
}

export async function apiUpdateStatus(
  id: StatusId,
  patch: Partial<Pick<StatusDefinition, 'label' | 'color'>>,
): Promise<StatusDefinition> {
  return request<StatusDefinition>(`/api/statuses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: patch,
  })
}

export async function apiDeleteStatus(id: StatusId): Promise<void> {
  await request<void>(`/api/statuses/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function apiReorderStatuses(ids: StatusId[]): Promise<StatusDefinition[]> {
  return request<StatusDefinition[]>('/api/statuses/reorder', {
    method: 'POST',
    body: { ids },
  })
}

// --- Columns ---

export async function apiReorderColumns(ids: ColumnId[]): Promise<BoardColumn[]> {
  return request<BoardColumn[]>('/api/columns/reorder', {
    method: 'POST',
    body: { ids },
  })
}

export async function apiMoveTaskToColumn(
  columnId: ColumnId,
  taskId: TaskId,
  index: number,
): Promise<BoardColumn> {
  return request<BoardColumn>(
    `/api/columns/${encodeURIComponent(columnId)}/tasks/${encodeURIComponent(taskId)}`,
    { method: 'POST', body: { index } },
  )
}

export async function apiReorderTasksInColumn(
  columnId: ColumnId,
  oldIndex: number,
  newIndex: number,
): Promise<BoardColumn> {
  return request<BoardColumn>(
    `/api/columns/${encodeURIComponent(columnId)}/tasks/reorder`,
    { method: 'POST', body: { oldIndex, newIndex } },
  )
}

export async function apiSyncColumns(): Promise<BoardColumn[]> {
  return request<BoardColumn[]>('/api/columns/sync', { method: 'POST' })
}

// --- Settings ---

export interface SettingsPatch {
  viewMode?: ViewMode
  theme?: ThemeName
}

export interface SettingsWire {
  viewMode: ViewMode
  theme: ThemeName
}

export async function apiPatchSettings(patch: SettingsPatch): Promise<SettingsWire> {
  return request<SettingsWire>('/api/settings', { method: 'PATCH', body: patch })
}
