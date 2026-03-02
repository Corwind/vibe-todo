import { ClipboardList } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  message: string
  action?: ReactNode
}

export function EmptyState({ message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <ClipboardList size={48} className="text-[var(--color-text-muted)]" />
      <p className="text-sm text-[var(--color-text-secondary)]">{message}</p>
      {action}
    </div>
  )
}
