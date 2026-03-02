import { X } from 'lucide-react'

interface DatePickerProps {
  value: string | null
  onChange: (date: string | null) => void
  label?: string
}

export function DatePicker({ value, onChange, label }: DatePickerProps) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</label>
      )}
      <div className="flex items-center gap-1">
        <input
          type="date"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
          className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2 py-1.5 text-sm text-[var(--color-text)]"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-tertiary)] cursor-pointer"
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  )
}
