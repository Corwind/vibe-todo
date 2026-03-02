import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type {
  SharePayload, ShareTask, ShareStatus, ShareColumn,
  Task, StatusDefinition, BoardColumn, ViewMode, ThemeName,
} from '../types'

export interface EncodeOptions {
  statuses?: StatusDefinition[]
  viewMode?: ViewMode
  theme?: ThemeName
  columns?: BoardColumn[]
}

export interface ShareData {
  tasks: Task[]
  statuses?: StatusDefinition[]
  viewMode?: ViewMode
  theme?: ThemeName
  columns?: BoardColumn[]
}

function toShareTask(task: Task): ShareTask {
  return {
    i: task.id,
    t: task.title,
    d: task.description,
    s: task.status,
    p: task.priority,
    dd: task.dueDate,
    sd: task.startDate,
    dep: task.dependsOn,
    o: task.sortOrder,
    c: task.createdAt,
  }
}

function fromShareTask(st: ShareTask): Task {
  return {
    id: st.i,
    title: st.t,
    description: st.d,
    status: st.s,
    priority: st.p,
    dueDate: st.dd,
    startDate: st.sd ?? null,
    dependsOn: st.dep,
    sortOrder: st.o,
    createdAt: st.c || new Date().toISOString(),
    updatedAt: st.c || new Date().toISOString(),
  }
}

function toShareStatus(s: StatusDefinition): ShareStatus {
  return { id: s.id, l: s.label, c: s.color, d: s.isDefault }
}

function fromShareStatus(ss: ShareStatus): StatusDefinition {
  return { id: ss.id, label: ss.l, color: ss.c, isDefault: ss.d ?? false }
}

function toShareColumn(col: BoardColumn): ShareColumn {
  return { id: col.id, t: col.title, s: col.status, ti: col.taskIds }
}

function fromShareColumn(sc: ShareColumn): BoardColumn {
  return { id: sc.id, title: sc.t, status: sc.s, taskIds: sc.ti }
}

export function encode(tasks: Task[], options?: EncodeOptions): string {
  const payload: SharePayload = {
    v: options ? 2 : 1,
    tasks: tasks.map(toShareTask),
  }
  if (options) {
    if (options.statuses) payload.statuses = options.statuses.map(toShareStatus)
    if (options.viewMode) payload.viewMode = options.viewMode
    if (options.theme) payload.theme = options.theme
    if (options.columns) payload.columns = options.columns.map(toShareColumn)
  }
  return compressToEncodedURIComponent(JSON.stringify(payload))
}

export function decode(data: string): ShareData | null {
  if (!data) return null

  try {
    const json = decompressFromEncodedURIComponent(data)
    if (!json) return null

    const payload: unknown = JSON.parse(json)
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('v' in payload) ||
      !('tasks' in payload)
    ) {
      return null
    }

    const p = payload as SharePayload
    if (p.v !== 1 && p.v !== 2) return null
    if (!Array.isArray(p.tasks)) return null

    const tasks = p.tasks.map((st) => fromShareTask(st as ShareTask))
    const result: ShareData = { tasks }

    if (p.v === 2) {
      if (p.statuses) result.statuses = p.statuses.map(fromShareStatus)
      if (p.viewMode) result.viewMode = p.viewMode
      if (p.theme) result.theme = p.theme
      if (p.columns) result.columns = p.columns.map(fromShareColumn)
    }

    return result
  } catch {
    return null
  }
}
