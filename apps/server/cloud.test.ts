import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { CloudProfiles, type CloudData } from './cloud'
import { firebaseProfiles } from './firebase'
import { digest, Store } from './store'
import { service } from './service'

const saved = {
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
} as const
const doc: CloudData = { version: 1, name: 'Mira', avatar: 4, ocean: saved }
const mock = () => ({
  apiKey: 'fake',
  verify: vi.fn(async (token: string) => {
    if (token !== 'verified') throw Error('invalid token')
    return 'test-uid'
  }),
  read: vi.fn(async (_key: string): Promise<unknown> => doc),
  write: vi.fn(async (_key: string, _data: CloudData) => {}),
})

test('Firebase defaults off and malformed saves cannot trigger a destructive overwrite', async () => {
  vi.stubEnv('RONDA_FIREBASE_ENABLED', '')
  try {
    expect(await firebaseProfiles()).toBeUndefined()
  } finally {
    vi.unstubAllEnvs()
  }
  const backend = mock()
  const cloud = new CloudProfiles(backend)
  backend.read.mockResolvedValueOnce({ ...doc, version: 2 })
  await expect(cloud.login({} as Store, 'verified', doc)).rejects.toThrow()
  await cloud.close()
  expect(backend.write).not.toHaveBeenCalled()
})

test('only changes sync, burst writes coalesce, the last change flushes on shutdown', async () => {
  vi.useFakeTimers()
  try {
    const backend = mock()
    const cloud = new CloudProfiles(backend)
    const store = {
      firebaseUser: async () => ({ id: 'me', name: doc.name, avatar: doc.avatar }),
    } as unknown as Store
    const profile = await cloud.login(store, 'verified', doc)
    cloud.profile(profile)
    cloud.saveCreature('me', saved)
    await vi.advanceTimersByTimeAsync(5000)
    expect(backend.write).not.toHaveBeenCalled()
    for (let n = 1; n <= 100; n++) cloud.saveCreature('me', { ...saved, growth: 7300 + n })
    await vi.advanceTimersByTimeAsync(2000)
    expect(backend.write).toHaveBeenCalledTimes(1)
    expect(backend.write.mock.calls[0][1].ocean?.growth).toBe(7400)
    cloud.profile({ ...profile, name: 'Nova' })
    await vi.advanceTimersByTimeAsync(290_000)
    expect(backend.write).toHaveBeenCalledTimes(1)
    await cloud.close()
    expect(backend.write).toHaveBeenCalledTimes(2)
    expect(backend.write.mock.calls[1][1]).toEqual({
      ...doc,
      name: 'Nova',
      ocean: { ...saved, growth: 7400 },
    })
    backend.read.mockResolvedValueOnce(undefined)
    const empty = new CloudProfiles(backend)
    await empty.login(store, 'verified', doc)
    await empty.close()
    expect(backend.write).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})

test('verified identity restores its own animal in a guest-hosted room, with one read and one write', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ronda-profile-'))
  const store = new Store(dir)
  await store.init()
  const backend = mock()
  const cloud = new CloudProfiles(backend)
  const { server, hub, stop } = service(store, cloud)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const post = (path: string, body: object, cookie = '') =>
    fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]
  try {
    const guest = await post('guest', { name: 'Tester', avatar: 1 })
    const prior = cookieOf(guest)
    expect((await post('firebase', { uid: 'test-uid', idToken: 'invalid' }, prior)).ok).toBe(false)
    expect(backend.read).not.toHaveBeenCalled()
    const signed = await post('firebase', { uid: 'forged', idToken: 'verified' }, prior)
    expect(signed.ok).toBe(true)
    const { me } = await signed.json()
    expect(me).toMatchObject({ name: 'Mira', avatar: 4, registered: true, cloud: true })
    expect(JSON.stringify(me)).not.toContain('test-uid')
    expect(backend.read).toHaveBeenCalledWith(digest('test-uid'))
    expect((await post('register', { password: 'localpassword' }, cookieOf(signed))).ok).toBe(false)
    expect((await cloud.login(store, 'verified', doc)).id).toBe(me.id)
    expect(backend.read).toHaveBeenCalledTimes(1)
    const host = await store.guest('Local', 2)
    hub.connect(host.id, () => {})
    hub.connect(me.id, () => {})
    hub.action(host.id, { type: 'create', game: 'ocean', max: 3 })
    hub.action(me.id, { type: 'join', code: hub.snapshot(host.id).room!.code })
    hub.action(me.id, { type: 'ready', value: true })
    hub.action(host.id, { type: 'start' })
    const match = [...hub.rooms.values()][0].current!
    const view = (id: string) => match.api.view(id) as any
    expect(view(host.id).saved).toBeUndefined()
    expect(view(me.id).saved).toEqual(saved)
    hub.play(host.id, match.matchId, { type: 'resume', saved, uid: me.id })
    expect(view(host.id).me).toBeNull()
    hub.play(me.id, match.matchId, { type: 'resume', n: 15000, key: 'orca' })
    expect(view(me.id).me).toMatchObject({ body: { g: 0.73 }, coat: 9, meals: 4 })
    hub.action(me.id, { type: 'profile', name: 'Reef', avatar: 0 })
    hub.leaveRoom(me.id)
    expect(cloud.creature(me.id)).toEqual(saved)
    expect(cloud.creature(host.id)).toBeUndefined()
    expect((await post('logout', {}, cookieOf(signed))).ok).toBe(true)
  } finally {
    await stop()
    rmSync(dir, { recursive: true, force: true })
  }
  expect(backend.write).toHaveBeenCalledTimes(1)
  expect(backend.write).toHaveBeenCalledWith(digest('test-uid'), { ...doc, name: 'Reef', avatar: 0 })
})
