// Bootstrap-time loading of the Zustand store from the Go backend.
//
// `hydrateStore()` issues a single `GET /api/state` and writes the result
// into the store via `useStore.setState({...})`.  `useHydration()` is the
// React hook the App's gate uses to render a loader/error state until the
// initial hydration completes.

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGetState, ApiError } from './api'
import { useStore } from '../store'

export type HydrationStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface HydrationState {
  status: HydrationStatus
  error?: string
  retry: () => void
}

export async function hydrateStore(): Promise<void> {
  const state = await apiGetState()
  useStore.setState({
    tasks: state.tasks,
    columns: state.columns,
    statuses: state.statuses,
    viewMode: state.viewMode,
    theme: state.theme,
  })
  cacheThemeForNextPaint(state.theme)
}

// The pre-paint script in index.html reads this key to apply the theme class
// before React mounts, avoiding a flash of the default (light) background on
// reload. Writes are idempotent and tolerate storage being unavailable.
function cacheThemeForNextPaint(theme: string): void {
  try {
    localStorage.setItem('vibe-todo-theme', theme)
  } catch {
    // Storage disabled (private browsing, quota). Next paint will flash;
    // nothing else breaks.
  }
}

function describeError(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Unknown error while loading data.'
}

export function useHydration(): HydrationState {
  const [status, setStatus] = useState<HydrationStatus>('idle')
  const [error, setError] = useState<string | undefined>(undefined)
  const inflight = useRef(false)

  const run = useCallback(async () => {
    if (inflight.current) return
    inflight.current = true
    setStatus('loading')
    setError(undefined)
    try {
      await hydrateStore()
      setStatus('ready')
    } catch (err) {
      setError(describeError(err))
      setStatus('error')
    } finally {
      inflight.current = false
    }
  }, [])

  useEffect(() => {
    void run()
  }, [run])

  const retry = useCallback(() => {
    void run()
  }, [run])

  return { status, error, retry }
}
