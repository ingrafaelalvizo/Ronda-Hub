import { mkdtempSync, rmSync } from 'node:fs'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { WebSocket } from 'ws'
import type { HubState } from '../../packages/contracts'
import {
  cleanSave,
  playerSaves,
  careerSaves,
  recordSaves,
  saveLimits,
} from '../../packages/contracts/progress'
import { allowedByRules, fakeFirebase, makeToken, readRules } from '../../tests/fake-firebase'
import { blank, CloudError, CloudProfiles, maxStats, merge, pack, unpack, type CloudData } from './cloud'
import { firebaseProfiles, identify } from './firebase'
import { toFields, fromFields } from './firestore'
import { digest, Store, type Profile } from './store'
import { service } from './service'
import { loadEnvFiles } from './env'
import { accountPass, passedAccount } from './guest-pass'

const animal = {
  kind: 'fish',
  growth: 7300,
  coat: 9,
  zone: 'tropics',
  start: 2,
  visited: 1,
  stops: 1,
  meals: 4,
  offDiet: 0,
  prime: false,
}
const hero = { faction: 'republic', role: 'trooper', credits: 500, xp: 40, fits: [], relics: [], eggs: [] }
const data = (more: Partial<CloudData> = {}): CloudData => ({ ...blank('Mira', 4), ...more })
const round = (played: number, best = 10) => ({ played, best, last: best, detail: '', achievements: [] })

describe('the document', () => {
  test('has exactly the shape and sizes that the security rules accept, even when full', () => {
    const rules = readRules()
    const games = [...playerSaves, ...careerSaves, ...recordSaves].sort()
    expect([...rules.games].sort()).toEqual(games)
    expect(Object.keys(rules.slots).sort()).toEqual(games)
    expect(rules.texts.stats).toBe(maxStats)
    for (const game of games) expect(rules.slots[game]).toBeGreaterThanOrEqual(saveLimits[game] + 40)
    const full = data({
      name: 'ñ'.repeat(24),
      favorites: Array.from({ length: 64 }, (_, i) => 'g' + 'a'.repeat(36) + i),
      recent: Array.from({ length: 12 }, (_, i) => 'g' + 'a'.repeat(36) + i),
      stats: Object.fromEntries(
        Array.from({ length: 90 }, (_, i) => ['game-' + i, { ...round(i), detail: 'é'.repeat(80) }]),
      ),
      saves: Object.fromEntries(
        games.map((game) => [
          game,
          {
            at: 1767225600000,
            data: { fill: Array.from({ length: Math.floor(saveLimits[game] / 600) }, () => 'x'.repeat(590)) },
          },
        ]),
      ),
    })
    const doc = pack(full, 1)
    expect([...rules.only].sort()).toEqual(Object.keys(doc).sort())
    expect([...rules.all].sort()).toEqual(Object.keys(doc).sort())
    expect(allowedByRules(toFields(doc))).toBe(true)
    expect(JSON.stringify(toFields(doc)).length).toBeLessThan(90_000)
    expect(fromFields(toFields(doc))).toEqual(doc)
    expect(allowedByRules(toFields({ ...doc, admin: 'yes' }))).toBe(false)
    expect(allowedByRules(toFields({ ...doc, saves: { ...doc.saves, studio16: '{}' } }))).toBe(false)
    expect(allowedByRules(toFields(doc), toFields(doc))).toBe(false)
  })
  test('reads version 1, keeps saves it does not understand and refuses newer versions', () => {
    const old = unpack({ version: 1, name: 'Mira', avatar: 4, ocean: animal })
    expect(old.data.saves.ocean?.data).toEqual(animal)
    const doc = pack(data({ saves: { ocean: { at: 5, data: animal } } }), 3)
    const broken = { ...doc, saves: { ...doc.saves, ocean: '{"at":5,"data":{"kind":"dragon"}}' } }
    const read = unpack(broken)
    expect(read.data.saves.ocean).toBeUndefined()
    expect(pack(read.data, 4, read.kept).saves.ocean).toBe(broken.saves.ocean)
    expect(() => unpack({ ...doc, version: 3 })).toThrow()
    expect(() => unpack({ ...doc, name: '' })).toThrow()
  })
  test('ignores hostile keys in stats and saves', () => {
    const doc = pack(data(), 1)
    const stats = '{"__proto__":{"played":9,"best":1,"last":1},"constructor":{"played":9,"best":1,"last":1}}'
    expect(Object.keys(unpack({ ...doc, stats }).data.stats)).toEqual([])
    expect(({} as any).played).toBeUndefined()
    expect(cleanSave('beyonders', JSON.parse('{"xp":1,"__proto__":{"admin":true}}'))).toBeUndefined()
    expect(cleanSave('beyonders', { a: { constructor: { prototype: 1 } } })).toBeUndefined()
    expect(cleanSave('beyonders', { xp: 'x'.repeat(25_000) })).toBeUndefined()
    expect(cleanSave('beyonders', [1])).toBeUndefined()
    expect(cleanSave('studio16', { xp: 1 })).toBeUndefined()
    let deep: object = {}
    for (let i = 0; i < 40; i++) deep = { deep }
    expect(cleanSave('beyonders', deep)).toBeUndefined()
    expect(cleanSave('beyonders', hero)).toEqual(hero)
  })
  test('merges two devices without losing rounds, and keeps the save with more progress', () => {
    const base = data({ stats: { ocean: round(3) }, saves: { ocean: { at: 1, data: animal } } })
    const mine = {
      ...base,
      name: 'Nova',
      stats: { ocean: round(5, 20), aleta: round(1) },
      saves: {
        ocean: { at: 2, data: { ...animal, growth: 7400 } },
        mechanic: { at: 2, data: { version: 1, best: { a: 3 } } },
      },
    }
    const theirs = {
      ...base,
      favorites: ['ocean'],
      stats: { ocean: round(4, 15) },
      saves: { ocean: { at: 9, data: { ...animal, growth: 9000 } } },
    }
    const { data: both, older } = merge(base, mine, theirs)
    expect(both).toMatchObject({ name: 'Nova', favorites: ['ocean'] })
    expect(both.stats.ocean).toMatchObject({ played: 6, best: 20 })
    expect(both.stats.aleta.played).toBe(1)
    expect(both.saves.ocean?.data.growth).toBe(9000)
    expect(both.saves.mechanic).toBeDefined()
    expect(older).toEqual(['ocean'])
    expect(merge(base, base, theirs).data).toEqual(theirs)
    expect(merge(base, mine, base).data).toEqual(mine)
  })
})

describe('when it writes', () => {
  const store = {
    users: new Map([['me', { id: 'me', name: 'Mira', avatar: 4, favorites: [], recent: [], stats: {} }]]),
    cloudUser: async () => ({ profile: { id: 'me' }, copy: null }),
    keepCloud: () => {},
    update: () => {},
  } as unknown as Store
  const setup = (remote: unknown = pack(data({ saves: { ocean: { at: 5, data: animal } } }), 7)) => {
    const backend = {
      apiKey: 'fake',
      ownerMode: true,
      verify: vi.fn(async () => ({ uid: 'u', expires: Date.now() + 3600_000, verified: true })),
      read: vi.fn(async () => (remote ? { data: remote, stamp: 1 as unknown } : undefined)),
      write: vi.fn(async (..._: unknown[]) => 2 as unknown),
    }
    return { backend, cloud: new CloudProfiles(backend) }
  }
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  const grown = (n: number) => ({ ...animal, growth: 7300 + n })

  test('skips equal data, joins bursts, waits between writes and sends the rest on leave', async () => {
    const { backend, cloud } = setup()
    await cloud.login(store, 't', undefined)
    cloud.save('me', 'ocean', animal)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(backend.write).not.toHaveBeenCalled()
    expect(cloud.status('me')).toMatchObject({ state: 'saved' })
    for (let n = 1; n <= 100; n++) cloud.save('me', 'ocean', grown(n))
    expect(cloud.status('me')).toMatchObject({ state: 'saving' })
    await vi.advanceTimersByTimeAsync(3100)
    expect(backend.write).toHaveBeenCalledTimes(1)
    const [uid, doc, stamp] = backend.write.mock.calls[0] as any[]
    expect([uid, doc.rev, stamp]).toEqual(['u', 8, 1])
    expect(JSON.parse(doc.saves.ocean).data.growth).toBe(7400)
    cloud.save('me', 'ocean', grown(200))
    await vi.advanceTimersByTimeAsync(20_000)
    expect(backend.write).toHaveBeenCalledTimes(1)
    await cloud.flush('me')
    expect(backend.write).toHaveBeenCalledTimes(2)
    await cloud.flush('me')
    cloud.save('me', 'ocean', grown(300))
    await cloud.close()
    expect(backend.write).toHaveBeenCalledTimes(3)
    expect(backend.read).toHaveBeenCalledTimes(1)
  })
  test('never overwrites a newer version or a copy it could not read', async () => {
    const newer = setup({ version: 3, future: true })
    await newer.cloud.login(store, 't', undefined)
    newer.cloud.save('me', 'ocean', animal)
    await vi.advanceTimersByTimeAsync(3600_000)
    await newer.cloud.close()
    expect(newer.backend.write).not.toHaveBeenCalled()
    expect(newer.cloud.status('me')?.state).toBe('device')
    const { backend, cloud } = setup()
    backend.read.mockRejectedValueOnce(new CloudError('offline'))
    await cloud.login(store, 't', undefined)
    cloud.save('me', 'ocean', grown(1))
    expect(cloud.status('me')?.state).toBe('device')
    expect(backend.write).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(backend.read).toHaveBeenCalledTimes(2)
    expect((backend.write.mock.calls[0] as any)[1].rev).toBe(8)
    expect(cloud.status('me')?.state).toBe('saved')
  })
  test('looks again after a conflict and keeps the larger animal', async () => {
    const { backend, cloud } = setup()
    const notes: string[] = []
    cloud.onNotice = (_, text) => !!notes.push(text)
    await cloud.login(store, 't', undefined)
    backend.write.mockRejectedValueOnce(new CloudError('conflict'))
    backend.read.mockResolvedValueOnce({
      data: pack(data({ name: 'Elsewhere', saves: { ocean: { at: 99, data: grown(900) } } }), 12),
      stamp: 5,
    })
    cloud.save('me', 'ocean', grown(10))
    cloud.save('me', 'mechanic', { version: 1, best: { a: 1 } })
    await cloud.flush('me')
    const [, doc, stamp] = backend.write.mock.calls[1] as any[]
    expect([doc.rev, stamp, doc.name]).toEqual([13, 5, 'Elsewhere'])
    expect(JSON.parse(doc.saves.ocean).data.growth).toBe(8200)
    expect(doc.saves.mechanic).toBeDefined()
    expect(notes).toEqual([expect.stringMatching(/more progress/)])
  })
  test('asks for a fresh token instead of writing with an old one', async () => {
    const { backend, cloud } = setup()
    const asked = vi.fn()
    cloud.onToken = asked
    await cloud.login(store, 't', undefined)
    await vi.advanceTimersByTimeAsync(3600_000)
    cloud.save('me', 'ocean', grown(5))
    await vi.advanceTimersByTimeAsync(4000)
    expect(asked).toHaveBeenCalledWith('me')
    expect(backend.write).not.toHaveBeenCalled()
    backend.verify.mockResolvedValueOnce({
      uid: 'somebody-else',
      expires: Date.now() + 3600_000,
      verified: true,
    })
    await expect(cloud.refresh('me', 'stolen')).rejects.toThrow(/another account/)
    await cloud.refresh('me', 'new')
    await vi.advanceTimersByTimeAsync(4000)
    expect(backend.write).toHaveBeenCalledTimes(1)
    expect((backend.write.mock.calls[0] as any)[3]).toBe('new')
  })
})

test('Firebase stays off by default and the test address is refused on public sites', async () => {
  try {
    vi.stubEnv('RONDA_FIREBASE_ENABLED', '')
    expect(await firebaseProfiles()).toBeUndefined()
    vi.stubEnv('RONDA_FIREBASE_ENABLED', '1')
    vi.stubEnv('RONDA_FIREBASE_API_KEY', '')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await firebaseProfiles()).toBeUndefined()
    warn.mockRestore()
    vi.stubEnv('RONDA_FIREBASE_API_KEY', 'fake')
    vi.stubEnv('RONDA_FIREBASE_TEST_URL', 'http://127.0.0.1:1')
    await expect(firebaseProfiles({ hosted: true })).rejects.toThrow(/only works for tests/)
    vi.stubEnv('RONDA_FIREBASE_TEST_URL', 'http://example.com')
    await expect(firebaseProfiles()).rejects.toThrow(/only works for tests/)
    vi.stubEnv('RONDA_FIREBASE_TEST_URL', '')
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:1')
    await expect(firebaseProfiles()).rejects.toThrow(/emulator/)
  } finally {
    vi.unstubAllEnvs()
  }
  const claims = { uid: 'u', exp: 10, email: 'A@x.com', email_verified: false }
  expect(identify(claims, new Set())).toEqual({ uid: 'u', expires: 10_000, verified: false })
  expect(() => identify(claims, new Set(['a@x.com']))).toThrow(/Confirm your email/)
  expect(() => identify({ ...claims, email_verified: true }, new Set(['b@x.com']))).toThrow(/test group/)
  const env: NodeJS.ProcessEnv = { RONDA_A: 'real' }
  loadEnvFiles(['missing.env'], env)
  expect(env).toEqual({ RONDA_A: 'real' })
  const key = digest('u'),
    sid = 'a'.repeat(64),
    id = crypto.randomUUID(),
    pass = accountPass('secret', sid, key, id, Date.now() + 1000)
  expect(passedAccount('secret', sid, 'ronda_account=' + pass)).toEqual({ key, id })
  expect(passedAccount('secret', 'b'.repeat(64), 'ronda_account=' + pass)).toBeUndefined()
  expect(passedAccount('', sid, 'ronda_account=' + pass)).toBeUndefined()
})

// Every server here opens its own database, which takes seconds on a busy computer.
describe('the whole path, against a fake Firebase', { timeout: 120_000 }, () => {
  let fake: Awaited<ReturnType<typeof fakeFirebase>>
  const dirs: string[] = []
  const stops: (() => Promise<void>)[] = []
  beforeAll(async () => {
    fake = await fakeFirebase()
    vi.stubEnv('RONDA_FIREBASE_ENABLED', '1')
    vi.stubEnv('RONDA_FIREBASE_API_KEY', 'fake-key')
    vi.stubEnv('RONDA_FIREBASE_TEST_URL', fake.url)
  })
  afterEach(async () => {
    for (const stop of stops.splice(0)) await stop()
    fake.docs.clear()
    fake.log.length = 0
    fake.state.published = true
  })
  afterAll(async () => {
    vi.unstubAllEnvs()
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST
    await fake.close()
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  async function ronda(dir = mkdtempSync(join(tmpdir(), 'ronda-cloud-'))) {
    dirs.push(dir)
    const store = new Store(dir)
    await store.init()
    const cloud = (await firebaseProfiles())!
    const { server, hub, stop } = service(store, cloud)
    stops.push(stop)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    const call = async (path: string, cookie = '', body?: object, from = origin) => {
      const res = await fetch(origin + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { origin: from, cookie, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      })
      const set = res.headers.getSetCookie().find((c) => c.startsWith('ronda='))
      return { status: res.status, body: await res.json(), cookie: set?.split(';')[0] ?? cookie }
    }
    return {
      dir,
      store,
      cloud,
      hub,
      origin,
      call,
      async stop() {
        stops.splice(stops.indexOf(stop), 1)
        await stop()
      },
      async guest(name = 'Tester') {
        return (await call('guest', '', { name, avatar: 1 })).cookie
      },
    }
  }
  const doc = (uid: string) => unpack(fromFields(fake.docs.get(uid)!.fields))

  test('a guest who signs up keeps everything, and only the owner can use the session', async () => {
    const site = await ronda()
    const me = fake.add('me@example.com'),
      other = fake.add('other@example.com')
    const prior = await site.guest()
    const guest = (await site.call('me', prior)).body.me
    const profile = site.store.users.get(guest.id)!
    profile.favorites = ['ocean']
    site.store.result(crypto.randomUUID(), 'ocean', [{ id: guest.id, points: 12, detail: 'Fine' }])
    site.store.save(guest.id, 'hospital', { version: 1, fund: 40, best: { a: 2 }, legacy: { secret: 1 } })
    site.store.save(guest.id, 'studio16', { title: 'Song' })
    site.store.save(guest.id, 'beyonders', { version: 1, players: { [guest.id]: hero, friend: { xp: 9 } } })

    expect((await site.call('firebase', prior, { idToken: 'junk' })).status).toBe(400)
    expect((await site.call('firebase', prior, { idToken: makeToken(me, -5) })).status).toBe(400)
    const idToken = makeToken(me)
    expect((await site.call('firebase', prior, { idToken }, 'http://evil.example')).status).toBe(403)
    const signed = await site.call('firebase', prior, { idToken })
    expect(signed.body).toMatchObject({ fresh: true, me: { id: guest.id, registered: true, cloud: true } })
    expect(JSON.stringify(signed.body)).not.toContain(me.uid)
    // The guest cookie may have been planted or shared, so it must not open the account.
    expect(signed.cookie).not.toBe(prior)
    expect((await site.call('me', prior)).body.me).toBeNull()
    expect((await site.call('progress/hospital', prior)).status).toBe(401)

    await site.cloud.flush(guest.id)
    const saved = doc(me.uid)
    expect(saved.data).toMatchObject({
      name: 'Tester',
      favorites: ['ocean'],
      stats: { ocean: { played: 1, best: 12 } },
    })
    expect(saved.data.saves.hospital?.data).toEqual({ version: 1, fund: 40, best: { a: 2 } })
    expect(saved.data.saves.beyonders?.data).toEqual(hero)
    expect(JSON.stringify(fake.docs.get(me.uid))).not.toMatch(/Song|friend|secret/)
    expect(site.store.projects.get(guest.id + '/studio16')).toEqual({ title: 'Song' })

    // Another Firebase user cannot take over or renew this session, and a local password cannot be added.
    const stolen = await site.call('firebase', signed.cookie, { idToken: makeToken(other) })
    expect(stolen.body.error).toMatch(/another account/)
    expect((await site.call('firebase', signed.cookie, { idToken: makeToken(me) })).body.me.id).toBe(guest.id)
    expect((await site.call('register', signed.cookie, { password: 'localpassword' })).status).toBe(400)
    expect([...fake.docs.keys()]).toEqual([me.uid])

    expect((await site.call('logout', signed.cookie, {})).status).toBe(200)
    expect((await site.call('me', signed.cookie)).body.me).toBeNull()
  })

  test('progress from solo games is checked, kept apart per player and never goes backwards', async () => {
    const site = await ronda()
    const a = fake.add('a@example.com'),
      b = fake.add('b@example.com')
    const one = (await site.call('firebase', await site.guest('A'), { idToken: makeToken(a) })).cookie
    const two = (await site.call('firebase', '', { idToken: makeToken(b), name: 'B', avatar: 2 })).cookie
    const first = await site.call('progress/ocean', one, { data: animal })
    expect(first.body.at).toBeGreaterThan(0)
    expect((await site.call('progress/ocean', two)).body.saves).toEqual({})
    expect((await site.call('progress/ocean', one)).body.saves.ocean.data).toEqual(animal)
    for (const [game, bad, status] of [
      ['ocean', { ...animal, growth: 1e9 }, 422],
      ['ocean', { ...animal, hacked: true }, 422],
      ['studio16', { title: 'x' }, 400],
      ['__proto__', { a: 1 }, 400],
      ['beyonders', { xp: 'x'.repeat(30_000) }, 422],
    ] as const)
      expect((await site.call('progress/' + game, one, { data: bad })).status).toBe(status)
    expect((await site.call('progress/beyonders', one, { data: { xp: 'x'.repeat(60_000) } })).status).toBe(
      413,
    )
    expect((await site.call('progress/ocean', await site.guest(), { data: animal })).status).toBe(401)
    // An older copy from another device loses. One that grew from the stored copy wins even when smaller.
    const small = { ...animal, growth: 3000 }
    const stale = await site.call('progress/ocean', one, { data: small, seen: 1 })
    expect(stale.body.newer.data).toEqual(animal)
    expect(
      (await site.call('progress/ocean', one, { data: small, seen: first.body.at })).body.at,
    ).toBeGreaterThan(first.body.at)
  })

  test('without published rules progress stays on the server, survives a restart and is sent later', async () => {
    fake.state.published = false
    const site = await ronda()
    const me = fake.add('later@example.com')
    const { cookie, body } = await site.call('firebase', await site.guest('Later'), {
      idToken: makeToken(me),
    })
    await site.call('progress/beyonders', cookie, { data: hero })
    const notes: string[] = []
    let state: HubState | undefined
    site.hub.connect(body.me.id, (m) => {
      if (m.type === 'notice') notes.push(m.message)
      if (m.type === 'state') state = m.state
    })
    site.hub.connect(body.me.id, (m) => m.type === 'notice' && notes.push(m.message))
    expect(notes).toEqual([expect.stringMatching(/not active yet/)])
    expect(state?.sync).toMatchObject({
      state: 'device',
      message: expect.stringMatching(/stays on this server/),
    })
    await site.stop()
    expect(fake.docs.size).toBe(0)

    fake.state.published = true
    const again = await ronda(site.dir)
    expect((await again.call('me', cookie)).body.me).toBeNull()
    const back = await again.call('firebase', '', { idToken: makeToken(me) })
    expect(back.body.me).toMatchObject({ id: body.me.id, name: 'Later' })
    expect((await again.call('progress/beyonders', back.cookie)).body.saves.beyonders.data).toEqual(hero)
    await again.cloud.flush(body.me.id)
    expect(doc(me.uid).data.saves.beyonders?.data).toEqual(hero)
  })

  test('two servers share one account, and both guests and accounts can have progress', async () => {
    const me = fake.add('two@example.com')
    const east = await ronda(),
      west = await ronda()
    const one = await east.call('firebase', await east.guest('East'), { idToken: makeToken(me) })
    await east.call('progress/beyonders', one.cookie, { data: hero })
    await east.cloud.flush(one.body.me.id)
    const prior = await west.guest('West')
    const guest = (await west.call('me', prior)).body.me
    west.store.result(crypto.randomUUID(), 'aleta', [{ id: guest.id, points: 7, detail: '' }])
    const two = await west.call('firebase', prior, { idToken: makeToken(me) })
    expect(two.body).toMatchObject({ offer: true, fresh: false, me: { name: 'East' } })
    expect(two.body.me.id).not.toBe(guest.id)
    expect(two.body.me.stats.aleta).toBeUndefined()
    await west.call('carry', two.cookie, { guest: true })
    await west.call('carry', two.cookie, { guest: true })
    expect((await west.call('me', two.cookie)).body.me.stats.aleta.played).toBe(1)
    await west.cloud.flush(two.body.me.id)
    // East still holds the older revision. Its write is refused, merged and sent again.
    await east.call('progress/beyonders', one.cookie, { data: { ...hero, xp: 90 } })
    await east.call('progress/mechanic', one.cookie, { data: { version: 1, best: { a: 3 } } })
    await east.cloud.flush(one.body.me.id)
    const { data: final } = doc(me.uid)
    expect(final.stats.aleta.played).toBe(1)
    expect(final.saves.beyonders?.data.xp).toBe(90)
    expect(final.saves.mechanic).toBeDefined()
  })

  test('each player in a room gets their own animal back, whoever hosts', async () => {
    const site = await ronda()
    const me = fake.add('reef@example.com')
    const { cookie, body } = await site.call('firebase', await site.guest('Reef'), { idToken: makeToken(me) })
    const id = body.me.id
    await site.call('progress/ocean', cookie, { data: animal })
    const ws = new WebSocket(site.origin.replace('http', 'ws') + '/ws', {
      origin: site.origin,
      headers: { cookie },
    })
    const seen: string[] = []
    ws.on('message', (raw) => seen.push(JSON.parse(raw.toString()).type))
    await expect.poll(() => seen).toContain('state')
    const host = await site.store.guest('Local', 2)
    site.hub.connect(host.id, () => {})
    site.hub.action(host.id, { type: 'create', game: 'ocean', max: 3 })
    site.hub.action(id, { type: 'join', code: site.hub.snapshot(host.id).room!.code })
    site.hub.action(host.id, { type: 'start' })
    const match = [...site.hub.rooms.values()][0].current!
    const view = (who: string) => match.api.view(who) as any
    expect(view(host.id).saved).toBeUndefined()
    expect(view(id).saved).toEqual(animal)
    site.hub.play(host.id, match.matchId, { type: 'resume', saved: animal, uid: id })
    expect(view(host.id).me).toBeNull()
    site.hub.play(id, match.matchId, { type: 'resume' })
    expect(view(id).me).toMatchObject({ body: { g: 0.73 }, coat: 9 })
    site.hub.leaveRoom(id)
    await expect.poll(() => fake.docs.has(me.uid)).toBe(true)
    await expect.poll(() => doc(me.uid).data.saves.ocean?.data).toEqual(animal)
    expect(site.cloud.load(host.id, 'ocean')).toBeUndefined()
    const friend = fake.add('friend@example.com')
    ws.send(JSON.stringify({ type: 'token', idToken: makeToken(friend) }))
    await expect.poll(() => seen).toContain('error')
    expect((await site.call('me', cookie)).body.me.id).toBe(id)
    ws.terminate()
  })
  test('profiles without a friend list leak nothing about the account', async () => {
    const site = await ronda()
    const me = fake.add('private@example.com')
    const { body } = await site.call('firebase', await site.guest('Quiet'), { idToken: makeToken(me) })
    const p = site.store.users.get(body.me.id) as Profile
    expect(JSON.stringify(p)).not.toMatch(/private@|uid-/)
  })
})
