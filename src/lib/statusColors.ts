import { useStore } from '../store'
import type { StatusId } from '../types'

const FALLBACK_COLOR = '#d1d5db'

export function getStatusColor(statusId: StatusId): string {
  const statuses = useStore.getState().statuses
  const status = statuses.find((s) => s.id === statusId)
  return status?.color ?? FALLBACK_COLOR
}

export function getStatusLabel(statusId: StatusId): string {
  const statuses = useStore.getState().statuses
  const status = statuses.find((s) => s.id === statusId)
  return status?.label ?? statusId
}

export function useStatusColors(): Record<StatusId, string> {
  const statuses = useStore((s) => s.statuses)
  const map: Record<StatusId, string> = {}
  for (const s of statuses) {
    map[s.id] = s.color
  }
  return map
}
