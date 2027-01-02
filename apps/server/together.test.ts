import { PGlite } from '@electric-sql/pglite'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { WebSocket } from 'ws'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { ClientMessage, HubState, ServerMessage } from '../../packages/contracts'
import { Hub, type Kept } from './hub'
import { modules } from './registry'
import { service } from './service'
import { Store } from './store'

const minute = 60_000
const db = new Store('.tmp/together-tests', new PGlite())
beforeAll(() => db.init(), 30000)
afterAll(() => db.close())

async function party(names: string[]) {
  const hub = new Hub(db, modules)
  const ids = (await Promise.all(names.map((n) => db.guest(n, 0)))).map((p) => p.id)
  for (const id of ids) hub.connect(id, () => {})
  hub.action(ids[0], { type: 'party' })
  const code = hub.snapshot(ids[0]).party!.code
  for (const id of ids.slice(1)) hub.action(id, { type: 'join', code })
  return { hub, ids, code }
}

test('a code works until its party ends, and a lost connection keeps its place', async () => {
  const { hub, ids, code } = await party(['Maia', 'Kai', 'Noa'])
  const [owner, kai, noa] = ids
  const now = Date.now()
  hub.expire(now + 24 * 60 * minute)
  const late = (await db.guest('Late', 0)).id
  hub.connect(late, () => {})
  hub.action(late, { type: 'join', code })
  expect(hub.snapshot(late).party?.members).toHaveLength(4)
  hub.disconnect(owner, now)
  hub.expire(now + 30_000)
  expect(hub.snapshot(kai).party?.leader).toBe(owner)
  // Somebody else can pick the next game meanwhile, and the owner is still part of it.
  hub.expire(now + 50_000)
  expect(hub.snapshot(kai).party?.leader).toBe(kai)
  hub.expire(now + 29 * minute)
  expect(hub.snapshot(kai).party?.members).toHaveLength(4)
  hub.connect(owner, () => {})
  expect(hub.snapshot(owner).party?.code).toBe(code)
  hub.disconnect(noa, now)
  hub.expire(now + 31 * minute)
  expect(hub.snapshot(kai).party?.members).toHaveLength(3)
  hub.action(kai, { type: 'renew', target: 'party' })
  hub.connect(noa, () => {})
  expect(() => hub.action(noa, { type: 'join', code })).toThrow(/revoked/)
})

test('somebody who left their computer does not hold up the next game', async () => {
  const { hub, ids } = await party(['Maia', 'Kai', 'Noa'])
  const [owner, kai, noa] = ids
  hub.disconnect(noa, Date.now() - minute)
  hub.action(owner, { type: 'pick', game: 'poker' })
  hub.action(owner, { type: 'launch' })
  expect(hub.snapshot(kai).room?.members.map((m) => m.id)).toEqual([owner, kai])
  hub.connect(noa, () => {})
  hub.action(noa, { type: 'rejoin' })
  expect(hub.snapshot(noa).room?.members).toHaveLength(3)
  hub.shutdown()
})

test('another server brings the party and its browser match back, but never an older copy', async () => {
  const { hub, ids, code } = await party(['Maia', 'Kai', 'Noa'])
  const [owner, kai, noa] = ids
  const docs = new Map<string, Kept>()
  const history: Kept[] = []
  hub.keeper = {
    save: (doc) => {
      docs.set(doc.id, structuredClone(doc))
      history.push(structuredClone(doc))
    },
    drop: (id) => docs.delete(id),
  }
  hub.refresh()
  hub.flush()
  hub.action(owner, { type: 'pick', game: 'aleta', peerHosted: true })
  hub.action(owner, { type: 'launch' })
  hub.flush()
  const before = hub.snapshot(kai)
  expect(docs.size).toBe(2)

  const next = new Hub(db, modules)
  next.connect(kai, () => {})
  for (const doc of docs.values()) expect(next.revive(doc, kai)).toBe(true)
  const after = next.snapshot(kai)
  expect(after.party).toMatchObject({ id: before.party!.id, code, leader: owner })
  expect(after.room).toMatchObject({
    id: before.room!.id,
    matchId: before.room!.matchId,
    startedAt: before.room!.startedAt,
    peerHost: owner,
    phase: 'playing',
  })
  expect(after.party!.members.find((m) => m.id === owner)?.online).toBe(false)
  next.connect(owner, () => {})
  next.peer(kai, after.room!.id, owner, 'still here')
  for (const doc of docs.values()) expect(next.revive(doc, owner)).toBe(false)

  // Removed from the party here. Their old copy no longer opens it, and neither does a stranger's.
  next.keeper = { save() {}, drop() {} }
  next.action(owner, { type: 'kick', target: 'party', id: noa, reason: 'Test' })
  next.flush()
  next.connect(noa, () => {})
  const old = history.find((d) => d.kind === 'party')!
  expect(next.revive(old, noa)).toBe(false)
  expect(next.snapshot(noa).party).toBeUndefined()
  const stranger = (await db.guest('Stranger', 0)).id
  expect(new Hub(db, modules).revive(old, stranger)).toBe(false)
  // Once everybody has left on purpose, the party is over.
  for (const id of [kai, owner]) next.action(id, { type: 'leaveParty' })
  expect(next.revive({ ...old, rev: 999 }, kai)).toBe(false)
  hub.shutdown()
  next.shutdown()
})

test('a restart of our own server keeps the party', async () => {
  const pg = new PGlite()
  const first = new Store('.tmp/together-restart', pg)
  await first.init()
  const { hub, server, stop } = service(first)
  const a = (await first.guest('Maia', 1)).id,
    b = (await first.guest('Kai', 2)).id
  hub.connect(a, () => {})
  hub.connect(b, () => {})
  hub.action(a, { type: 'party', game: 'ocean' })
  const { code } = hub.snapshot(a).party!
  hub.action(b, { type: 'join', code })
  hub.flush()
  // Only flush what is waiting. The database itself goes on to the next server.
  await new Promise((r) => setTimeout(r, 400))
  const second = new Store('.tmp/together-restart', pg)
  await second.init()
  const next = new Hub(second, modules)
  for (const doc of await second.together<Kept>(30 * minute)) next.revive(doc)
  next.connect(b, () => {})
  const state = next.snapshot(b).party!
  expect(state).toMatchObject({ code, leader: a, pick: { game: 'ocean' } })
  expect(state.members.map((m) => [m.name, m.online])).toEqual([
    ['Maia', false],
    ['Kai', true],
  ])
  server.close()
  await stop()
}, 40_000)

// Two Vercel instances with nothing in common but the secret.
test('players go from one instance to another with the same name, party and match', async () => {
  const secret = process.env.RONDA_GUEST_SECRET
  process.env.RONDA_GUEST_SECRET = 'f'.repeat(64)
  const sites = await Promise.all(
    [0, 1].map(async (i) => {
      const store = new Store('.tmp/together-worker-' + i, new PGlite())
      await store.init()
      const site = service(store, undefined, { hosted: true, renewAfter: 1500 })
      site.server.listen(0, '127.0.0.1')
      await once(site.server, 'listening')
      return { ...site, host: '127.0.0.1:' + (site.server.address() as AddressInfo).port }
    }),
  )
  const open = async (site: (typeof sites)[number], cookie: string, tickets: string[] = []) => {
    const ws = new WebSocket('ws://' + site.host + '/ws', {
      origin: 'https://' + site.host,
      headers: { cookie },
    })
    const c = {
      ws,
      server: '',
      renewals: 0,
      resumed: false,
      state: undefined as HubState | undefined,
      copies: new Map<string, string>(),
      send: (m: ClientMessage) => ws.send(JSON.stringify(m)),
    }
    ws.on('message', (raw) => {
      const m: ServerMessage = JSON.parse(raw.toString())
      if (m.type === 'hello') c.server = m.server
      if (m.type === 'state') c.state = m.state
      if (m.type === 'keep') c.copies.set(m.id, m.ticket)
      if (m.type === 'resumed') c.resumed = true
      if (m.type === 'renew') c.renewals++
    })
    await once(ws, 'open')
    c.send({ type: 'resume', tickets })
    await expect.poll(() => c.resumed && !!c.state).toBe(true)
    return c
  }
  try {
    const cookies = await Promise.all(
      ['Maia', 'Kai'].map(async (name) => {
        const res = await fetch('http://' + sites[0].host + '/api/guest', {
          method: 'POST',
          headers: { origin: 'https://' + sites[0].host, 'content-type': 'application/json' },
          body: JSON.stringify({ name, avatar: 3 }),
        })
        return res.headers
          .getSetCookie()
          .map((c) => c.split(';')[0])
          .join('; ')
      }),
    )
    const a = await open(sites[0], cookies[0]),
      b = await open(sites[0], cookies[1])
    a.send({ type: 'party' })
    await expect.poll(() => a.state?.party?.code).toBeTruthy()
    b.send({ type: 'join', code: a.state!.party!.code })
    await expect.poll(() => a.state?.party?.members.length).toBe(2)
    a.send({ type: 'pick', game: 'aleta', peerHosted: true })
    a.send({ type: 'launch' })
    await expect.poll(() => b.state?.room?.matchId).toBeTruthy()
    await expect.poll(() => b.copies.size).toBe(2)
    // Warned in time, before the host cuts the connection.
    await expect.poll(() => b.renewals, { timeout: 8000 }).toBeGreaterThan(0)

    const before = b.state!
    const me = await fetch('http://' + sites[1].host + '/api/me', { headers: { cookie: cookies[1] } })
    expect((await me.json()).me).toMatchObject({ id: before.me.id, name: 'Kai' })
    b.ws.terminate()
    a.ws.terminate()
    const b2 = await open(sites[1], cookies[1], [...b.copies.values()])
    expect(b2.server).not.toBe(b.server)
    await expect.poll(() => b2.state?.room?.matchId).toBe(before.room!.matchId)
    const a2 = await open(sites[1], cookies[0], [...a.copies.values()])
    await expect.poll(() => a2.state?.party?.members.every((m) => m.online)).toBe(true)
    expect(a2.state!.party).toMatchObject({ code: before.party!.code, leader: a.state!.me.id })
    expect(a2.state!.me).toMatchObject({ id: a.state!.me.id, handle: a.state!.me.handle, name: 'Maia' })

    // Nobody can write their own copy.
    const forged = [...a.copies.values()].map((t) => t.replace(/.$/, (c) => (c === '0' ? '1' : '0')))
    const c = await open(sites[0], cookies[0], forged)
    a2.ws.close()
    b2.ws.close()
    c.ws.close()
  } finally {
    process.env.RONDA_GUEST_SECRET = secret
    if (secret === undefined) delete process.env.RONDA_GUEST_SECRET
    await Promise.all(sites.map((s) => s.stop()))
  }
}, 60_000)
