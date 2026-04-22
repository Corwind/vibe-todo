// Minimal hydration-time loader used by the App's hydration gate.
// Pure CSS spinner, no extra dependency.  Colors come from the existing
// theme variables so the loader matches whichever theme is active.

interface AppLoaderProps {
  message?: string
  error?: string
  onRetry?: () => void
}

export function AppLoader({ message = 'Loading…', error, onRetry }: AppLoaderProps) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4"
      style={{ background: 'var(--color-bg)', color: 'var(--color-text)' }}
    >
      {error ? (
        <>
          <div className="text-base font-medium" style={{ color: 'var(--color-danger)' }}>
            Could not load data
          </div>
          <div className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            {error}
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md px-3 py-1.5 text-sm font-medium"
              style={{ background: 'var(--color-primary)', color: 'white' }}
            >
              Retry
            </button>
          )}
        </>
      ) : (
        <>
          <div
            className="h-10 w-10 animate-spin rounded-full"
            style={{
              border: '3px solid var(--color-border)',
              borderTopColor: 'var(--color-primary)',
            }}
          />
          <div className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            {message}
          </div>
        </>
      )}
    </div>
  )
}
