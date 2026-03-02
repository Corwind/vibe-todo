import { useShareUrl } from '../hooks/useShareUrl'
import { useTheme } from '../hooks/useTheme'
import { ShareBanner } from '../components/share/ShareBanner'
import { ShareView } from '../components/share/ShareView'
import { ThemePicker } from '../components/layout/ThemePicker'

export function SharePage() {
  useTheme()
  const { tasks, error } = useShareUrl()

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-4">
        <p className="text-sm" style={{ color: 'var(--color-danger)' }}>
          {error}
        </p>
        <a
          href="/"
          className="text-sm font-medium underline"
          style={{ color: 'var(--color-primary)' }}
        >
          Go to the app
        </a>
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-screen">
      <ShareBanner />
      <div className="flex items-center justify-between px-4 py-3">
        <h1 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>
          Shared Tasks ({tasks!.length})
        </h1>
        <ThemePicker />
      </div>
      <ShareView tasks={tasks!} />
    </div>
  )
}
