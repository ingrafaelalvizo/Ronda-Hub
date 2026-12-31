import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: 'apps/web',
  plugins: [react()],
  worker: { format: 'es' },
  build: { outDir: '../../dist', emptyOutDir: true, chunkSizeWarningLimit: 650 },
  server: {
    fs: { allow: ['../..'] },
    proxy: {
      '/api': { target: 'http://127.0.0.1:3210', changeOrigin: false },
      '/ws': { target: 'ws://127.0.0.1:3210', ws: true, changeOrigin: false },
      '/health': 'http://127.0.0.1:3210',
    },
  },
})
