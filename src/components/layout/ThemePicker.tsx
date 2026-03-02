import { Check } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'

export function ThemePicker() {
  const { theme, setTheme, themes } = useTheme()

  return (
    <div className="flex items-center gap-2">
      {themes.map((t) => {
        const isActive = t.name === theme
        return (
          <button
            key={t.name}
            type="button"
            title={t.label}
            aria-label={`Switch to ${t.label} theme`}
            aria-pressed={isActive}
            onClick={() => setTheme(t.name)}
            className="relative flex items-center justify-center rounded-full transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            style={{
              width: 24,
              height: 24,
              backgroundColor: t.previewColors.primary,
              boxShadow: isActive
                ? `0 0 0 2px var(--color-bg), 0 0 0 4px ${t.previewColors.primary}`
                : undefined,
            }}
          >
            {isActive && (
              <Check
                size={14}
                strokeWidth={3}
                color={t.name === 'light' ? '#ffffff' : '#111827'}
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
