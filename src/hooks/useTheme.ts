import { useEffect } from 'react'
import { useStore } from '../store'
import { themeConfigs } from '../lib/themeConfig'
import type { ThemeName } from '../types'

export function useTheme() {
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)

  useEffect(() => {
    document.documentElement.className =
      theme === 'light' ? '' : `theme-${theme}`
  }, [theme])

  return { theme, setTheme, themes: themeConfigs } as const
}

export type { ThemeName }
