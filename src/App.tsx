import type { ReactNode } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router'
import { AppPage } from './pages/AppPage'
import { SharePage } from './pages/SharePage'
import { useHydration } from './lib/hydration'
import { AppLoader } from './components/common/AppLoader'
import { Toaster } from './components/common/Toaster'

// HydrationGate blocks the UI until the initial GET /api/state has populated
// the Zustand store.  On error it shows the loader's error pane with a
// Retry button wired to useHydration().retry.
function HydrationGate({ children }: { children: ReactNode }) {
  const { status, error, retry } = useHydration()
  if (status === 'ready') return <>{children}</>
  return <AppLoader error={status === 'error' ? error ?? 'Unknown error' : undefined} onRetry={retry} />
}

export default function App() {
  return (
    <>
      <Toaster />
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <HydrationGate>
                <AppPage />
              </HydrationGate>
            }
          />
          <Route path="/share" element={<SharePage />} />
        </Routes>
      </BrowserRouter>
    </>
  )
}
