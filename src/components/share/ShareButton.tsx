import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { useStore } from '../../store'
import { encode } from '../../lib/shareCodec'

export function ShareButton() {
  const tasks = useStore((s) => s.tasks)
  const statuses = useStore((s) => s.statuses)
  const viewMode = useStore((s) => s.viewMode)
  const theme = useStore((s) => s.theme)
  const syncColumnsFromTasks = useStore((s) => s.syncColumnsFromTasks)
  const [copied, setCopied] = useState(false)

  async function handleShare() {
    const allTasks = Object.values(tasks)
    const activeTasks = allTasks.filter((t) => t.status !== 'archived')
    if (activeTasks.length === 0) return

    // Ensure columns are in sync before encoding
    syncColumnsFromTasks()
    const columns = useStore.getState().columns
    const data = encode(activeTasks, { statuses, viewMode, theme, columns })
    const url = `${window.location.origin}/share?data=${data}`

    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback: prompt user to copy manually
      window.prompt('Copy this share link:', url)
    }
  }

  const baseClasses =
    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ' +
    'border transition-colors cursor-pointer'

  if (copied) {
    return (
      <button
        type="button"
        onClick={handleShare}
        className={baseClasses}
        style={{
          backgroundColor: 'var(--color-success)',
          color: '#ffffff',
          borderColor: 'var(--color-success)',
        }}
      >
        <Share2 size={14} />
        Link copied!
      </button>
    )
  }

  // Outlined-primary style: primary-colored border + text at rest, fills with
  // primary on hover. Makes the button read as an actionable call-to-action
  // rather than a subdued/disabled pill.
  return (
    <button
      type="button"
      onClick={handleShare}
      className={
        baseClasses +
        ' border-[var(--color-primary)] text-[var(--color-primary)]' +
        ' hover:bg-[var(--color-primary)] hover:text-white'
      }
    >
      <Share2 size={14} />
      Share
    </button>
  )
}
