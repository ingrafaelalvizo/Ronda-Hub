import { mkdtempSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { firebaseProfiles } from './firebase'
import { service } from './service'
import { Store } from './store'

// Vercel owns the listener. No process locks or writes to the read-only application directory.
const [wasm, data] = await Promise.all([
  readFile(new URL('./pglite.wasm', import.meta.url)),
  readFile(new URL('./pglite.data', import.meta.url)),
])
const db = new PGlite({
  wasmModule: await WebAssembly.compile(wasm),
  fsBundle: new Blob([data]),
})
const store = new Store(mkdtempSync(join(tmpdir(), 'ronda-')), db)
await store.init()
const { server } = service(store, await firebaseProfiles({ hosted: true }), { hosted: true })
export default server
