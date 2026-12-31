import { z } from 'zod'
import { creatureSchema } from '../../games/ocean/save'
import { digest, type Profile, type Store } from './store'

const schema = z.strictObject({
  version: z.literal(1),
  name: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u),
  avatar: z.int().min(0).max(7),
  ocean: creatureSchema.optional(),
})
export type CloudData = z.infer<typeof schema>
export interface ProfileBackend {
  apiKey: string
  verify: (token: string) => Promise<string>
  read: (key: string) => Promise<unknown>
  write: (key: string, data: CloudData) => Promise<void>
}
type Entry = {
  key: string
  data: CloudData
  written?: string
  next: number
  timer?: NodeJS.Timeout
  saving?: Promise<void>
  failures: number
}

// One Ronda process owns the games and the latest checkpoint for each signed-in player.
export class CloudProfiles {
  private accounts = new Map<string, Promise<Profile>>()
  private entries = new Map<string, Entry>()
  private closing = false
  onError = (_id: string) => {}
  constructor(readonly backend: ProfileBackend) {}

  async login(store: Store, token: string, guest: Pick<Profile, 'name' | 'avatar'>) {
    const uid = await this.backend.verify(token)
    const key = digest(uid)
    let account = this.accounts.get(key)
    if (!account) {
      account = this.open(store, key, guest).catch((err) => {
        this.accounts.delete(key)
        throw err
      })
      this.accounts.set(key, account)
    }
    return account
  }
  private async open(store: Store, key: string, guest: Pick<Profile, 'name' | 'avatar'>) {
    const raw = await this.backend.read(key)
    // A failed read or unknown version must never overwrite an existing document.
    const data = schema.parse(
      raw === undefined ? { version: 1, name: guest.name, avatar: guest.avatar } : raw,
    )
    const p = await store.firebaseUser(key, data.name, data.avatar)
    this.entries.set(p.id, {
      key,
      data,
      next: 0,
      failures: 0,
      written: raw === undefined ? undefined : JSON.stringify(data),
    })
    return p
  }
  profile({ id, name, avatar }: Profile) {
    const entry = this.entries.get(id)
    if (entry) this.change(id, entry, { ...entry.data, name, avatar })
  }
  creature(id: string) {
    return this.entries.get(id)?.data.ocean
  }
  saveCreature(id: string, value: unknown) {
    const entry = this.entries.get(id)
    if (entry) this.change(id, entry, { ...entry.data, ocean: creatureSchema.parse(value) })
  }
  private change(id: string, entry: Entry, data: CloudData) {
    entry.data = schema.parse(data)
    entry.failures = 0
    this.schedule(id, entry)
  }
  private schedule(id: string, entry: Entry) {
    if (this.closing || entry.saving || entry.timer || JSON.stringify(entry.data) === entry.written) return
    entry.timer = setTimeout(
      () => {
        entry.timer = undefined
        void this.flush(id, entry)
      },
      Math.max(1500, entry.next - Date.now()),
    )
    entry.timer.unref()
  }
  private async flush(id: string, entry: Entry) {
    const snapshot = entry.data
    const json = JSON.stringify(snapshot)
    if (json === entry.written) return
    entry.next = Date.now() + 300_000
    entry.saving = this.backend
      .write(entry.key, snapshot)
      .then(() => {
        entry.written = json
        entry.failures = 0
      })
      .catch(() => {
        entry.failures++
        this.onError(id)
      })
    await entry.saving
    entry.saving = undefined
    if (entry.failures < 3) this.schedule(id, entry)
  }
  async close() {
    this.closing = true
    await Promise.all(
      [...this.entries].map(async ([id, entry]) => {
        // Signing in alone does not create a Firestore document.
        if (!entry.timer && !entry.saving && !entry.failures) return
        clearTimeout(entry.timer)
        await entry.saving
        await this.flush(id, entry)
      }),
    )
  }
}
