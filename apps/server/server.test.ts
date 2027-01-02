import { mkdtempSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { WebSocket } from 'ws'
import { test, expect, vi } from 'vitest'
import type { ClientMessage, HubState, ServerMessage, User } from '../../packages/contracts'
import { Store } from './store'
import { service } from './service'

test('real DB, HTTP, WS, atomic rooms, recording, isolation, suggestions, auth and restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ronda-test-'))
  const db = new Store(dir)
  await db.init()
  const { server, hub, stop } = service(db)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const post = (path: string, data: any, cookie = '', via = origin) =>
    fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { origin: via, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  async function guest(name: string, prior?: string) {
    const res = prior
      ? await fetch(origin + '/api/me', { headers: { cookie: prior } })
      : await post('guest', { name, avatar: 4 })
    const me = (await res.json()).me as User
    const cookie = prior || res.headers.get('set-cookie')!.split(';')[0]
    const ws = new WebSocket(origin.replace('http', 'ws') + '/ws', { origin, headers: { cookie } })
    let state: HubState
    let view: any,
      err = ''
    ws.on('message', (raw) => {
      const msg: ServerMessage = JSON.parse(raw.toString())
      if (msg.type === 'state') state = msg.state
      if (msg.type === 'view') view = msg.state
      if (msg.type === 'error') err = msg.message
    })
    await expect.poll(() => state?.me?.id).toBe(me.id)
    return {
      id: me.id,
      cookie,
      me,
      ws,
      get state() {
        return state
      },
      get view() {
        return view
      },
      get err() {
        return err
      },
      send(m: ClientMessage) {
        err = ''
        ws.send(JSON.stringify(m))
      },
      game(data: unknown) {
        this.send({ type: 'game', matchId: state.room!.matchId!, data })
      },
    }
  }
  let owner = '',
    token = '',
    match = '',
    collaborator = ''
  try {
    expect((await post('guest', { name: 'A', avatar: 0 }, '', 'http://elsewhere.invalid')).status).toBe(403)
    const [a, b, c, d] = await Promise.all(['A', 'B', 'C', 'D'].map((name) => guest(name)))
    owner = a.id
    collaborator = b.id
    a.send({ type: 'friend', handle: b.me.handle })
    b.send({ type: 'friend', handle: a.me.handle })
    await expect.poll(() => a.state.friends.length).toBe(1)
    a.send({ type: 'favorite', game: 'studio16', value: true })
    a.send({ type: 'create', game: 'studio16', direct: true, max: 3 })
    await expect.poll(() => a.state.room?.phase).toBe('playing')
    const invalid = a.state.room!.code
    a.send({ type: 'renew', target: 'room' })
    await expect.poll(() => a.state.room?.code).not.toBe(invalid)
    const code = a.state.room!.code
    b.send({ type: 'join', code: invalid })
    await expect.poll(() => b.err).toMatch(/revoked/)
    b.send({ type: 'join', code, withParty: true })
    await expect.poll(() => a.state.party?.members.length).toBe(2)
    c.send({ type: 'join', code, withParty: true })
    d.send({ type: 'join', code, withParty: true })
    await expect.poll(() => c.err || d.err).toMatch(/full/)
    let [winner, other] = c.err ? [d, c] : [c, d]
    await expect.poll(() => a.state.room!.members.length).toBe(3)
    expect(a.state.room!.members).toHaveLength(3)
    expect(a.state.party!.members).toHaveLength(3)
    expect(other.state.rooms).toHaveLength(0)
    expect(other.state.party).toBeUndefined()
    match = a.state.room!.matchId!
    other.send({ type: 'create', game: 'studio16', direct: true })
    await expect.poll(() => other.view?.project.title).toBeTruthy()
    a.game({ type: 'save', title: 'Prueba' })
    await expect.poll(() => b.view?.project.title).toBe('Prueba')
    expect(other.view.project.title).not.toBe('Prueba')
    const history = 'history/studio16'
    const list = (cookie: string) =>
      fetch(origin + '/api/' + history, { headers: { cookie } }).then((res) => res.json())
    b.game({ type: 'consent', agree: true })
    await expect.poll(() => a.view.project.exportOK[b.id]).toBe(true)
    const first = (await list(a.cookie)).revisions[0]
    expect(first.title).toBe('Prueba')
    expect(new Date(first.at).toISOString()).toBe(first.at)
    expect((await list(b.cookie)).revisions).toEqual([])
    expect((await post(history, { id: first.id })).status).toBe(401)
    expect((await post(history, { id: first.id }, b.cookie)).ok).toBe(false)
    expect((await post(history, { id: first.id }, a.cookie)).ok).toBe(false)
    const previous = once(winner.ws, 'close')
    winner = await guest('', winner.cookie)
    expect((await previous)[0]).toBe(4001)
    const wav = Buffer.from(
      '524946462600000057415645666d74201000000001000100c05d000080bb00000200100064617461020000000001',
      'hex',
    )
    const chunkUrl = origin + '/api/audio/' + match + '/' + randomUUID()
    const size = 192 * 1024
    const recording = Buffer.alloc(size * 2 + 2, 7)
    wav.copy(recording)
    recording.writeUInt32LE(recording.length - 8, 4)
    recording.writeUInt32LE(recording.length - 44, 40)
    const part = (start: number, payload: Buffer, session = winner.cookie, url = chunkUrl) =>
      fetch(url, {
        method: 'PUT',
        headers: {
          origin,
          cookie: session,
          'Content-Range': 'bytes ' + start + '-' + (start + payload.length - 1) + '/' + recording.length,
        },
        body: new Uint8Array(payload),
      })
    const beginning = recording.subarray(0, size)
    const middle = recording.subarray(size, size * 2)
    const end = recording.subarray(size * 2)
    const outOfOrder = await part(size, middle)
    expect(outOfOrder.status).toBe(409)
    expect((await outOfOrder.json()).next).toBe(0)
    expect(await (await part(0, beginning)).json()).toEqual({ ok: true, next: size, complete: false })
    expect((await fetch(chunkUrl, { headers: { cookie: a.cookie } })).ok).toBe(false)
    expect((await part(size, middle, a.cookie)).ok).toBe(false)
    expect((await part(size * 2, end)).status).toBe(409)
    winner.ws.close()
    await expect.poll(() => hub.online.has(winner.id)).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 10_050))
    winner = await guest('', winner.cookie)
    await expect.poll(() => winner.view?.project.title).toBe('Prueba')
    expect(winner.state.room?.matchId).toBe(match)
    expect(winner.view.voiceAllowed).toBe(true)
    expect(await (await part(0, beginning)).json()).toEqual({ ok: true, next: size, complete: false })
    expect((await part(0, Buffer.alloc(size))).ok).toBe(false)
    expect(await (await part(size, middle)).json()).toEqual({ ok: true, next: size * 2, complete: false })
    const commits = await Promise.all([part(size * 2, end), part(size * 2, end)])
    for (const result of commits)
      expect(await result.json()).toEqual({ ok: true, next: recording.length, complete: true })
    expect(await (await part(0, beginning)).json()).toEqual({
      ok: true,
      next: recording.length,
      complete: true,
    })
    expect((await part(0, Buffer.alloc(size))).ok).toBe(false)
    expect(
      Buffer.from(await (await fetch(chunkUrl, { headers: { cookie: a.cookie } })).arrayBuffer()),
    ).toEqual(recording)
    const bad = chunkUrl + '2'
    expect((await part(0, Buffer.alloc(size), winner.cookie, bad)).ok).toBe(true)
    expect((await part(size, middle, winner.cookie, bad)).ok).toBe(true)
    expect((await part(size * 2, end, winner.cookie, bad)).ok).toBe(false)
    expect((await fetch(bad, { headers: { cookie: a.cookie } })).ok).toBe(false)
    for (const suffix of ['3', '4', '5'])
      expect((await part(0, beginning, winner.cookie, chunkUrl + suffix)).ok).toBe(true)
    expect((await part(0, beginning, winner.cookie, chunkUrl + '6')).ok).toBe(false)
    b.game({ type: 'voice', status: { session: 'bus1', live: true, muted: false } })
    await expect.poll(() => a.view.voice[b.id]?.live).toBe(true)
    a.send({ type: 'social', action: 'mute', id: b.id })
    await expect.poll(() => a.view.voice[b.id]).toBeUndefined()
    expect(winner.view.voice[b.id]?.live).toBe(true)
    a.send({ type: 'social', action: 'unmute', id: b.id })
    await expect.poll(() => a.view.voice[b.id]?.live).toBe(true)
    const clip = origin + '/api/audio/' + match + '/' + randomUUID()
    expect(
      (await fetch(clip, { method: 'PUT', headers: { origin, cookie: a.cookie }, body: wav.subarray(1) })).ok,
    ).toBe(false)
    expect((await fetch(clip, { method: 'PUT', headers: { origin, cookie: a.cookie }, body: wav })).ok).toBe(
      true,
    )
    expect((await fetch(clip, { headers: { cookie: b.cookie } })).ok).toBe(true)
    expect((await fetch(clip, { headers: { cookie: other.cookie } })).ok).toBe(false)
    a.game({ type: 'role', user: b.id, listener: true })
    await expect.poll(() => b.view.project.listeners.includes(b.id)).toBe(true)
    expect(
      (await fetch(clip + '2', { method: 'PUT', headers: { origin, cookie: b.cookie }, body: wav })).ok,
    ).toBe(false)
    a.game({ type: 'role', user: b.id, listener: false })
    a.game({ type: 'arm', index: 0, count: false })
    await expect.poll(() => b.view.artists[a.id].recording).toBe(true)
    a.send({ type: 'gather' })
    await expect.poll(() => a.err).toMatch(/recording/i)
    a.game({ type: 'cancel' })
    a.game({ type: 'end' })
    await expect.poll(() => b.state.room?.phase).toBe('finished')
    db.result(match, 'studio16', [{ id: a.id, points: 777, detail: 'duplicate' }])
    expect(db.users.get(a.id)!.stats.studio16.played).toBe(1)
    b.send({ type: 'suggest', game: 'fifth-line' })
    await expect.poll(() => a.state.party?.ideas[b.id]).toBe('fifth-line')
    expect(a.state.party?.last).toMatchObject({ game: 'studio16' })
    a.send({ type: 'gather' })
    await expect.poll(() => b.state.room).toBeUndefined()
    a.send({ type: 'pick', game: 'fifth-line', options: { arena: 'luna', duration: 5 } })
    await expect.poll(() => b.state.party?.pick?.options.arena).toBe('luna')
    b.send({ type: 'ready', value: true })
    await expect.poll(() => a.state.party?.members.find((m) => m.id === b.id)?.ready).toBe(true)
    a.send({ type: 'launch' })
    a.send({ type: 'launch' })
    await expect.poll(() => winner.state.room?.game).toBe('fifth-line')
    expect(winner.state.room?.phase).toBe('playing')
    expect(winner.state.room?.options).toMatchObject({ arena: 'luna', duration: 5 })
    expect(hub.metrics.switches).toBe(1)
    expect(() => hub.play(a.id, match, {})).toThrow()
    a.send({ type: 'gather' })
    a.send({ type: 'pick', game: 'studio16' })
    a.send({ type: 'launch' })
    await expect.poll(() => winner.view?.project?.title).toBe('Prueba')
    a.send({ type: 'end' })
    await expect.poll(() => b.state.room?.phase).toBe('finished')
    const starts = hub.metrics.starts
    a.send({ type: 'start' })
    a.send({ type: 'start' })
    await expect.poll(() => a.err).toMatch(/started/)
    expect(hub.metrics.starts).toBe(starts + 1)
    expect(hub.metrics.rematches).toBe(1)
    b.game({ type: 'consent', agree: false })
    await expect.poll(() => a.view.project.exportOK[b.id]).toBe(false)
    a.game({ type: 'role', user: b.id, listener: true })
    a.game({ type: 'save', title: 'Nueva versión' })
    await expect.poll(() => a.view.project.title).toBe('Nueva versión')
    a.send({ type: 'social', id: b.id, action: 'block' })
    await expect.poll(() => b.state.room).toBeUndefined()
    b.send({ type: 'join', code: a.state.room!.code })
    await expect.poll(() => b.err).toMatch(/permission/)
    expect(b.state.friends).toHaveLength(0)
    const register = await post('register', { password: 'localTestPass' }, a.cookie)
    expect(register.ok).toBe(true)
    expect(db.session(a.cookie)).toBeUndefined()
    const login = await post('login', { handle: a.me.handle, password: 'localTestPass' })
    token = login.headers.get('set-cookie')!.split(';')[0].split('=')[1]
    expect(db.session(token)?.id).toBe(a.id)
    a.ws.close()
    await expect.poll(() => hub.online.has(a.id)).toBe(false)
    hub.expire(Date.now() + 10_000)
    expect(hub.snapshot(winner.id).room?.leader).toBe(a.id)
    hub.expire(Date.now() + 50_000)
    expect(hub.snapshot(winner.id).room?.leader).toBe(winner.id)
    expect(hub.snapshot(winner.id).party?.leader).toBe(winner.id)
    hub.expire(Date.now() + 125_000) // the seat in the room is free again after two minutes
    const ownerCookie = 'ronda=' + token
    expect((await list(ownerCookie)).revisions[0].title).toBe('Nueva versión')
    expect((await post(history, { id: first.id }, ownerCookie)).ok).toBe(false)
    winner.send({ type: 'leave' })
    await expect.poll(() => winner.state.room).toBeUndefined()
    expect(await (await post(history, { id: first.id }, ownerCookie)).json()).toEqual({ ok: true })
    const recovered = (await list(ownerCookie)).revisions
    expect(recovered[0].title).toBe('Prueba')
    expect(recovered[1].title).toBe('Nueva versión')
    // Fail one transaction, then allow the real PostgreSQL retry and replay the result.
    const otherMatch = other.state.room!.matchId!
    const write = vi.spyOn(db.db, 'transaction').mockRejectedValueOnce(new Error('test-only failure'))
    other.send({ type: 'end' })
    await expect.poll(() => db.failures).toBe(1)
    db.result(otherMatch, 'studio16', [{ id: other.id, points: 100, detail: 'duplicate' }])
    await expect.poll(() => write.mock.calls.length).toBeGreaterThanOrEqual(2)
    write.mockRestore()
  } finally {
    await stop()
  }
  const restored = new Store(dir)
  try {
    await restored.init()
    expect(restored.session(token)?.favorites).toEqual(['studio16'])
    expect(restored.session(token)?.stats.studio16.played).toBe(2)
    expect((await restored.db.query('SELECT * FROM results WHERE game=$1', ['studio16'])).rows).toHaveLength(
      7,
    )
    expect(restored.projects.get(owner + '/studio16')).toMatchObject({
      title: 'Prueba',
      listeners: [collaborator],
      exportOK: { [collaborator]: false },
    })
    expect(restored.clips.size).toBe(2)
  } finally {
    await restored.close()
    if (dir.startsWith(join(tmpdir(), 'ronda-test-'))) rmSync(dir, { recursive: true, force: true })
  }
}, 60_000)

test('host controls, access requests, invite eligibility, mute, reporting and party movement', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ronda-test-'))
  const db = new Store(dir)
  await db.init()
  const { hub, stop } = service(db)
  try {
    const [a, b, c, d] = await Promise.all(['Alba', 'Beto', 'Celia', 'Dani'].map((n, i) => db.guest(n, i)))
    const events = new Map<string, ServerMessage[]>()
    for (const p of [a, b, c, d]) {
      const out: ServerMessage[] = []
      events.set(p.id, out)
      hub.connect(p.id, (m) => out.push(m))
    }
    const view = (p: User) => hub.snapshot(p.id)
    hub.action(a.id, { type: 'friend', handle: b.handle })
    hub.action(b.id, { type: 'social', action: 'accept', id: a.id })
    hub.action(a.id, { type: 'create', game: 'studio16', privacy: 'private', max: 4 })
    hub.action(a.id, { type: 'invite', id: b.id, target: 'room' })
    expect(view(b).invitations[0].code).toBe(view(a).room!.code)
    hub.action(a.id, { type: 'renew', target: 'room' })
    expect(view(b).invitations).toEqual([])
    expect(view(b).friends[0].action).toBe('ask')
    expect(view(b).friends[0].game).toBeUndefined()
    hub.action(b.id, { type: 'access', id: a.id })
    expect(view(a).room!.requests[0].id).toBe(b.id)
    hub.action(a.id, { type: 'approve', id: b.id, allow: true })
    expect(view(b).party).toBeUndefined()
    hub.action(a.id, { type: 'options', privacy: 'friends' })
    expect(() => hub.action(c.id, { type: 'join', code: view(a).room!.code })).toThrow(/friends/)
    hub.action(a.id, { type: 'options', privacy: 'public' })
    hub.action(c.id, { type: 'public', room: view(c).rooms[0].id })
    hub.action(c.id, { type: 'ready', value: true })
    expect(view(a).room!.members[2].ready).toBe(true)
    hub.action(a.id, { type: 'social', id: c.id, action: 'mute' })
    hub.action(c.id, { type: 'quick', index: 1 })
    expect(events.get(a.id)!.some((m) => m.type === 'quick')).toBe(false)
    expect(events.get(b.id)!.some((m) => m.type === 'quick')).toBe(true)
    hub.action(a.id, { type: 'social', id: c.id, action: 'report', reason: 'Prueba local' })
    hub.action(a.id, { type: 'kick', target: 'room', id: c.id, reason: 'Prueba local' })
    expect(view(c).room).toBeUndefined()
    expect(view(c).rooms.length).toBe(0)
    expect(() => hub.action(c.id, { type: 'join', code: view(a).room!.code })).toThrow(/permission/)
    hub.action(a.id, { type: 'party' })
    hub.action(b.id, { type: 'join', code: view(a).party!.code })
    hub.action(d.id, { type: 'join', code: view(a).room!.code })
    hub.action(a.id, { type: 'transfer', target: 'room', id: d.id })
    expect(() => hub.action(a.id, { type: 'start' })).toThrow(/host/)
    hub.action(d.id, { type: 'start' })
    const match = view(d).room!.matchId
    hub.flush()
    const publicView = events.get(a.id)!.findLast((m) => m.type === 'view')
    expect(publicView?.state).toMatchObject({ voiceAllowed: false })
    hub.action(a.id, { type: 'pick', game: 'fifth-line' })
    expect(() => hub.action(a.id, { type: 'launch' })).toThrow(/Finish/)
    for (const p of [a, b]) hub.action(p.id, { type: 'leave' })
    expect(view(d).room!.matchId).toBe(match)
    hub.action(a.id, { type: 'launch' })
    expect(view(a).room!.game).toBe('fifth-line')
    expect(view(b).room!.game).toBe('fifth-line')
    expect(view(d).room!.matchId).toBe(match)
    expect(view(d).room!.members).toHaveLength(1)
    await expect
      .poll(async () => (await db.db.query('SELECT * FROM reports WHERE NOT reviewed')).rows.length)
      .toBe(1)
  } finally {
    await stop()
    if (dir.startsWith(join(tmpdir(), 'ronda-test-'))) rmSync(dir, { recursive: true, force: true })
  }
}, 30_000)
