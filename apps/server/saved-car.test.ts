import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { getGame } from '../../packages/contracts/catalog'
import { service } from './service'
import { Store } from './store'

// Track Workshop left the catalog. Cars saved in it must keep driving in Coast Rush.
test('a car saved in Track Workshop only drives on circuits that allow it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ronda-test-')),
    db = new Store(dir)
  await db.init()
  const { hub, stop } = service(db)
  try {
    expect(getGame('pista')).toBeUndefined()
    const parts = [2, 1, 0, 2, 1, 0, 2],
      owner = await db.guest('Alba', 1),
      other = await db.guest('Beto', 2)
    await db.save(owner.id, 'pista', { plans: { all: { design: { parts } } } })
    expect(() => hub.action(owner.id, { type: 'create', game: 'pista' })).toThrow(/unavailable/)
    const seen = (id: string, garage: string) => {
      hub.connect(id, () => {})
      hub.action(id, {
        type: 'create',
        game: 'costa',
        privacy: 'private',
        options: { ...getGame('costa')!.defaults, garage },
      })
      hub.action(id, { type: 'start' })
      const room = [...hub.rooms.values()].find((r) => r.owner === id)!,
        text = JSON.stringify(room.current!.api.view(id))
      hub.action(id, { type: 'leave' })
      return text.includes(JSON.stringify(parts))
    }
    expect(seen(owner.id, 'open')).toBe(true)
    expect(seen(owner.id, 'stock')).toBe(false)
    expect(seen(other.id, 'open')).toBe(false)
  } finally {
    await stop()
    rmSync(dir, { recursive: true, force: true })
  }
}, 30_000)
