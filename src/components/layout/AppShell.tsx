import type { ReactNode } from 'react'
import { useStore } from '../../store'

interface AppShellProps {
  header: ReactNode
  children: ReactNode
}

export function AppShell({ header, children }: AppShellProps) {
  const theme = useStore((s) => s.theme)
  const themeClass = theme === 'light' ? '' : `theme-${theme}`

  return (
    <div className={`flex min-h-screen flex-col ${themeClass}`}>
      {header}
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  )
}
