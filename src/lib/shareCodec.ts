import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { SharePayload, ShareTask, Task } from '../types'

const CURRENT_VERSION = 1

function toShareTask(task: Task): ShareTask {
  return {
    i: task.id,
    t: task.title,
    d: task.description,
    s: task.status,
    p: task.priority,
    dd: task.dueDate,
    dep: task.dependsOn,
    o: task.sortOrder,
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
    dependsOn: st.dep,
    sortOrder: st.o,
    createdAt: '',
    updatedAt: '',
  }
}

export function encode(tasks: Task[]): string {
  const payload: SharePayload = {
    v: CURRENT_VERSION,
    tasks: tasks.map(toShareTask),
  }
  return compressToEncodedURIComponent(JSON.stringify(payload))
}

export function decode(data: string): Task[] | null {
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

    const p = payload as { v: number; tasks: unknown[] }
    if (p.v !== CURRENT_VERSION) return null
    if (!Array.isArray(p.tasks)) return null

    return p.tasks.map((st) => fromShareTask(st as ShareTask))
  } catch {
    return null
  }
}
