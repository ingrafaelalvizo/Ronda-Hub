import { build } from 'vite'

// Bundle the same server modules used by Play.cmd. Keep the server outside the static site.
await build({
  configFile: false,
  publicDir: false,
  build: {
    ssr: 'apps/server/vercel.ts',
    target: 'node22',
    outDir: '.ronda-server',
    rollupOptions: { output: { entryFileNames: 'server.mjs' } },
  },
})
