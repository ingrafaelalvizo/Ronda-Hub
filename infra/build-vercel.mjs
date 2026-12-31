import { copyFile } from 'node:fs/promises'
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

// Vercel rejects files attached below a symlink that is also in the function.
// pnpm links the PGlite package, so stage its runtime assets next to our bundle.
for (const file of ['pglite.data', 'pglite.wasm']) {
  await copyFile(new URL(file, import.meta.resolve('@electric-sql/pglite')), '.ronda-server/' + file)
}
