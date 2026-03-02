import type { ThemeName } from '../types'

export interface ThemeConfig {
  name: ThemeName
  label: string
  previewColors: {
    bg: string
    primary: string
    accent: string
  }
}

export const themeConfigs: ThemeConfig[] = [
  {
    name: 'light',
    label: 'Light',
    previewColors: { bg: '#ffffff', primary: '#6366f1', accent: '#8b5cf6' },
  },
  {
    name: 'dark',
    label: 'Dark',
    previewColors: { bg: '#111827', primary: '#818cf8', accent: '#a78bfa' },
  },
  {
    name: 'ocean',
    label: 'Ocean',
    previewColors: { bg: '#0f172a', primary: '#38bdf8', accent: '#22d3ee' },
  },
  {
    name: 'forest',
    label: 'Forest',
    previewColors: { bg: '#14120e', primary: '#4ade80', accent: '#a3e635' },
  },
  {
    name: 'sunset',
    label: 'Sunset',
    previewColors: { bg: '#1c1017', primary: '#f472b6', accent: '#fb923c' },
  },
]
