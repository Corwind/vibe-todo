import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { decode } from '../lib/shareCodec'
import type { Task } from '../types'

interface ShareUrlResult {
  tasks: Task[] | null
  error: string | null
}

export function useShareUrl(): ShareUrlResult {
  const [searchParams] = useSearchParams()
  const data = searchParams.get('data')

  return useMemo<ShareUrlResult>(() => {
    if (!data) {
      return { tasks: null, error: 'No shared data found in URL.' }
    }

    const tasks = decode(data)
    if (!tasks) {
      return { tasks: null, error: 'Could not decode shared data. The link may be invalid or corrupted.' }
    }

    return { tasks, error: null }
  }, [data])
}
