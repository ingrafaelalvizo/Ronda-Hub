import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { firebaseProfiles } from './firebase'
import { service } from './service'
import { Store } from './store'

// Vercel owns the listener. No process locks or writes to the read-only application directory.
const store = new Store(mkdtempSync(join(tmpdir(), 'ronda-')), new PGlite())
await store.init()
const { server } = service(store, await firebaseProfiles(), { hosted: true })
export default server
