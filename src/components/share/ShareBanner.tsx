import { Link } from 'react-router'
import { Eye } from 'lucide-react'

export function ShareBanner() {
  return (
    <div
      className="flex items-center justify-between px-4 py-3"
      style={{
        backgroundColor: 'var(--color-bg-tertiary)',
        borderBottom: '1px solid var(--color-border)',
      }}
    >
      <div className="flex items-center gap-2" style={{ color: 'var(--color-text-secondary)' }}>
        <Eye size={16} />
        <span className="text-sm font-medium">
          You are viewing a shared task list
        </span>
      </div>
      <Link
        to="/"
        className="text-sm font-medium underline transition-colors hover:opacity-80"
        style={{ color: 'var(--color-primary)' }}
      >
        Create your own
      </Link>
    </div>
  )
}
