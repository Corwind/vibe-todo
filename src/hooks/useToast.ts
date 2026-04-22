// Tiny toast queue stored in a Zustand singleton (no extra dependency).
// Slice mutators on API failure call `useToast.getState().show(message)` to
// surface the error; `<Toaster />` subscribes via the React hook and renders
// the visible stack.

import { create } from 'zustand'

export type ToastLevel = 'error' | 'info' | 'success'

export interface Toast {
  id: number
  message: string
  level: ToastLevel
}

interface ToastStore {
  toasts: Toast[]
  show: (message: string, level?: ToastLevel, ms?: number) => void
  dismiss: (id: number) => void
}

let nextId = 1

export const useToast = create<ToastStore>((set, get) => ({
  toasts: [],
  show: (message, level = 'error', ms = 4000) => {
    const id = nextId++
    set((state) => ({ toasts: [...state.toasts, { id, message, level }] }))
    if (ms > 0) {
      setTimeout(() => get().dismiss(id), ms)
    }
  },
  dismiss: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
  },
}))
