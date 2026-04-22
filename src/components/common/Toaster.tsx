import { useToast } from '../../hooks/useToast'

export function Toaster() {
  const toasts = useToast((s) => s.toasts)
  const dismiss = useToast((s) => s.dismiss)

  if (toasts.length === 0) return null

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => dismiss(t.id)}
          className="pointer-events-auto max-w-sm rounded-md border px-3 py-2 text-sm shadow-lg text-left cursor-pointer"
          style={{
            background: 'var(--color-bg-secondary)',
            color: t.level === 'error' ? 'var(--color-danger)' : 'var(--color-text)',
            borderColor: t.level === 'error' ? 'var(--color-danger)' : 'var(--color-border)',
          }}
        >
          {t.message}
        </button>
      ))}
    </div>
  )
}
