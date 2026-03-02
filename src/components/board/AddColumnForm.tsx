import { useState } from 'react'
import { Check } from 'lucide-react'
import { useStore } from '../../store'

const PRESET_COLORS = [
  { value: '#94a3b8', name: 'slate' },
  { value: '#f87171', name: 'red' },
  { value: '#fb923c', name: 'orange' },
  { value: '#fbbf24', name: 'amber' },
  { value: '#4ade80', name: 'green' },
  { value: '#2dd4bf', name: 'teal' },
  { value: '#60a5fa', name: 'blue' },
  { value: '#a78bfa', name: 'violet' },
  { value: '#f472b6', name: 'pink' },
] as const

interface AddColumnFormProps {
  onClose: () => void
}

export function AddColumnForm({ onClose }: AddColumnFormProps) {
  const [label, setLabel] = useState('')
  const [color, setColor] = useState<string>(PRESET_COLORS[0].value)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = label.trim()
    if (!trimmed) return
    useStore.getState().addStatus(trimmed, color)
    onClose()
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-[280px] shrink-0 flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-3"
    >
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="Column name..."
        autoFocus
        className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
      />

      <div className="flex flex-wrap gap-1.5">
        {PRESET_COLORS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            onClick={() => setColor(preset.value)}
            title={preset.name}
            className="flex h-6 w-6 items-center justify-center rounded-full transition-transform hover:scale-110"
            style={{ backgroundColor: preset.value }}
          >
            {color === preset.value && (
              <Check size={14} className="text-white drop-shadow-sm" />
            )}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!label.trim()}
          className="rounded-md bg-[var(--color-accent)] px-3 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          Add
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-[var(--color-border)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-tertiary)]"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
