import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { decode, type ShareData } from '../lib/shareCodec'

interface ShareUrlResult {
  data: ShareData | null
  error: string | null
}

export function useShareUrl(): ShareUrlResult {
  const [searchParams] = useSearchParams()
  const data = searchParams.get('data')

  return useMemo<ShareUrlResult>(() => {
    if (!data) {
      return { data: null, error: 'No shared data found in URL.' }
    }

    const decoded = decode(data)
    if (!decoded) {
      return { data: null, error: 'Could not decode shared data. The link may be invalid or corrupted.' }
    }

    return { data: decoded, error: null }
  }, [data])
}
