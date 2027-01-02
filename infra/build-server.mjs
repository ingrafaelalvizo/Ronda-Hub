import { build } from 'vite'

// The server as one plain JavaScript file. Starting it takes about 150 MB less memory than running the
// TypeScript sources, which is what makes it fit on a small host.
await build({
  configFile: false,
  publicDir: false,
  build: {
    ssr: 'apps/server/index.ts',
    target: 'node22',
    outDir: '.ronda-host',
    rollupOptions: { output: { entryFileNames: 'server.mjs' } },
  },
})
