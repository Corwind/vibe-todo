import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import tailwindcss from '@tailwindcss/vite'

// During `npm run dev` Vite serves the frontend on :5173 and proxies every
// /api/* request to the Go backend on :8080.  In production the Go binary
// serves the built assets itself, so the proxy is irrelevant there.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
