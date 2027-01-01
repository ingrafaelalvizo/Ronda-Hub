import express, { type Request, type Response, type NextFunction } from 'express'
import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import type { ClientMessage } from '../../packages/contracts'
import { getGame } from '../../packages/contracts/catalog'
import { Hub, identity } from './hub'
import { check, digest, hashPassword, Rejection, sessionSeconds, Store, user } from './store'
import { modules } from './registry'
import { liveWriter } from './live'
import type { CloudProfiles } from './cloud'
import { guestExpiry, guestPass } from './guest-pass'

class Limits {
  private counts = new Map<string, { end: number; n: number }>()
  consume(key: string, limit: number, ms = 1000, cost = 1) {
    const now = Date.now()
    let entry = this.counts.get(key)
    if (!entry || entry.end <= now) {
      entry = { end: now + ms, n: 0 }
      this.counts.set(key, entry)
    }
    entry.n += cost
    return entry.n <= limit
  }
  clear() {
    for (const [key, { end }] of this.counts) if (end < Date.now()) this.counts.delete(key)
  }
}

function cookie(req: IncomingMessage) {
  return req.headers.cookie?.match(/(?:^|;\s*)ronda=([0-9a-f]{64})(?:;|$)/)?.[1] ?? ''
}
function sameOrigin(req: IncomingMessage, hosted: boolean) {
  const origin = req.headers.origin
  if (!origin) return false
  if (process.env.APP_ORIGIN) return origin === process.env.APP_ORIGIN
  return !!req.headers.host && origin === (hosted ? 'https://' : 'http://') + req.headers.host
}
function message(err: unknown) {
  return err instanceof Rejection ? err.message : 'Request failed.'
}
function conflict(ws: WebSocket, code: number) {
  ws.close(code)
  setTimeout(() => {
    if (ws.readyState !== WebSocket.CLOSED) ws.terminate()
  }, 1500).unref()
}
const sensitive = new Set([
  'join',
  'friend',
  'invite',
  'social',
  'public',
  'access',
  'quick',
  'propose',
  'renew',
])
const mb = 1024 * 1024
const maxWav = 44 + 48000 * 40
const maxPart = 192 * 1024
const draftTTL = 5 * 60_000
type Draft = { author: string; wav: Buffer; next: number; until: number }
function parseRange(value: string, bytes: Buffer) {
  const match = /^bytes (\d{1,7})-(\d{1,7})\/(\d{1,7})$/.exec(value)
  check(match && Buffer.isBuffer(bytes), 'Invalid audio range.')
  const [start, end, total] = match.slice(1).map(Number)
  check(
    total >= 46 &&
      total <= maxWav &&
      !(total % 2) &&
      start <= end &&
      end < total &&
      end - start + 1 === bytes.length &&
      bytes.length <= maxPart,
    'Audio chunk does not match the range.',
  )
  return { start, end, total }
}
// The studio's encoder always writes canonical 24 kHz, 16-bit mono LPCM.
function validAudio(w: Buffer) {
  return (
    Buffer.isBuffer(w) &&
    w.length >= 46 &&
    w.length <= maxWav &&
    !(w.length % 2) &&
    w.toString('latin1', 0, 4) === 'RIFF' &&
    w.readUInt32LE(4) === w.length - 8 &&
    w.toString('latin1', 8, 16) === 'WAVEfmt ' &&
    w.readUInt32LE(16) === 16 &&
    w.readUInt16LE(20) === 1 &&
    w.readUInt16LE(22) === 1 &&
    w.readUInt32LE(24) === 24000 &&
    w.readUInt32LE(28) === 48000 &&
    w.readUInt16LE(32) === 2 &&
    w.readUInt16LE(34) === 16 &&
    w.toString('latin1', 36, 40) === 'data' &&
    w.readUInt32LE(40) === w.length - 44
  )
}
type Link = { ws: WebSocket; cookie: string; last: number }

export function service(store: Store, cloud?: CloudProfiles, { hosted = false, lan = false } = {}) {
  const hub = new Hub(store, modules, cloud, hosted || lan)
  const guestSecret = (hosted && process.env.RONDA_GUEST_SECRET) || ''
  if (cloud) cloud.onError = (id) => hub.error(id, 'Cloud save delayed. Keep this server running to retry.')
  const app = express()
  const server = createServer(app)
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
    perMessageDeflate: {
      threshold: 1400,
      serverNoContextTakeover: true,
      clientNoContextTakeover: true,
      zlibDeflateOptions: { level: 1, memLevel: 7 },
    },
  })
  const links = new Map<string, Link>()
  const limits = new Limits()
  const metrics = { requests: 0, errors: 0, opened: 0 }
  const secure = hosted || process.env.APP_ORIGIN?.startsWith('https://') === true
  const uploads = new Map<string, number>()
  const pendingClips = new Map<string, Promise<void>>()
  const drafts = new Map<string, Draft>()
  function expireDrafts() {
    const now = Date.now()
    for (const [key, draft] of drafts) if (draft.until <= now) drafts.delete(key)
  }
  function startDraft(key: string, author: string, total: number) {
    const all = [...drafts.values()]
    const mine = all.filter((d) => d.author === author)
    const allocated = (list: Draft[]) => list.reduce((n, d) => n + d.wav.length, 0)
    check(mine.length < 3 && allocated(mine) + total <= 4 * mb, 'Finish other uploads or wait five minutes.')
    check(all.length < 64 && allocated(all) + total <= 32 * mb, 'Server processing other takes. Try later.')
    const draft = { author, wav: Buffer.alloc(total), next: 0, until: Date.now() + draftTTL }
    drafts.set(key, draft)
    return draft
  }
  let shuttingDown = false
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    // A Vercel rewrite can present the original path or the function URL with route captures.
    if (hosted && req.path === '/api/ronda') {
      const path = req.query.rondaPath
      if (typeof path !== 'string' || !/^[\w-]+(?:\/[\w-]+)*$/.test(path)) {
        res.sendStatus(404)
        return
      }
      req.url = '/api/' + path
    }
    metrics.requests++
    res.set('X-Request-ID', randomUUID())
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'no-referrer')
    res.set('Cross-Origin-Resource-Policy', 'same-origin')
    res.set('X-Frame-Options', 'DENY')
    if (shuttingDown) {
      res.sendStatus(503)
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req, hosted)) {
      res.status(403).json({ error: 'Origin not allowed.' })
      return
    }
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'private, no-store')
    next()
  })
  app.get(['/api/health', '/health'], (_req, res) =>
    res.json({ ok: !shuttingDown, service: 'ronda', protocol: 1 }),
  )
  app.get('/api/metrics', (req, res) => {
    if (hosted || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')) {
      res.sendStatus(403)
      return
    }
    res.json({
      ...metrics,
      ...hub.metrics,
      tickTiming: hub.tickTiming(),
      clients: links.size,
      rooms: hub.rooms.size,
      groups: hub.parties.size,
      failedWrites: store.failures,
      memory: process.memoryUsage().rss,
      cpu: process.cpuUsage(),
      uptime: process.uptime(),
    })
  })
  app.get('/api/me', (req, res) => {
    const p = store.session(cookie(req))
    res.json({ me: p ? user(p) : null })
  })
  const authLimit = (req: Request, res: Response, next: NextFunction) => {
    if (!limits.consume('auth:' + req.socket.remoteAddress, 60, 60_000)) {
      res.status(429).json({ error: 'Wait a minute and try again.' })
      return
    }
    next()
  }
  let pendingLogin = 0
  if (cloud) app.get('/api/firebase/config', (_req, res) => res.json({ apiKey: cloud.backend.apiKey }))
  app.post(
    [
      '/api/guest',
      '/api/logout',
      ...(lan ? [] : ['/api/login', '/api/register']),
      ...(cloud ? ['/api/firebase'] : []),
    ],
    authLimit,
    express.json({ limit: '4kb' }),
    async (req, res) => {
      const existing = cookie(req),
        current = store.session(existing),
        link = current && links.get(current.id)
      const old = link?.cookie === existing ? link : undefined
      const options = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' }
      if (req.path === '/api/logout') {
        await store.logout(existing)
        if (old) conflict(old.ws, 4003)
        res.clearCookie('ronda', options)
        if (hosted) res.clearCookie('ronda_guest', options)
        res.json({ me: null })
        return
      }
      const { name, avatar, handle, password, idToken } = req.body || {}
      let p, upgrade: string | undefined
      if (req.path === '/api/guest') {
        const guest = identity(name, avatar)
        p = await store.guest(guest.name, guest.avatar)
      } else {
        check(pendingLogin < 3, 'Too many attempts. Try again shortly.')
        pendingLogin++
        try {
          if (req.path === '/api/firebase') {
            check(
              cloud && current && !current.registered && !hub.snapshot(current.id).room,
              'Leave your game and sign in from a guest profile.',
            )
            check(typeof idToken === 'string' && idToken.length > 0 && idToken.length <= 3900)
            check(limits.consume('google:' + current.id, 5, 60_000), 'Wait a minute before signing in.')
            p = await cloud.login(store, idToken, current)
            check(current === store.session(existing) && !current.registered, 'Session changed. Try again.')
          } else if (req.path === '/api/register') {
            check(typeof password === 'string' && password.length <= 128)
            check(current && !current.registered, 'Continue as a guest.')
            p = current
            upgrade = await hashPassword(password)
            check(p === store.session(existing), 'Session expired.')
          } else {
            check(typeof password === 'string' && password.length <= 128)
            check(typeof handle === 'string' && handle.length <= 32)
            check(
              limits.consume('login:' + handle.trim().replace(/^@/, '').toLowerCase(), 8, 60_000),
              'Wait a minute before trying again.',
            )
            p = await store.login(handle, password)
          }
        } finally {
          pendingLogin--
        }
      }
      const sid = await store.issue(p, existing, upgrade)
      if (old) {
        if (upgrade) old.cookie = sid
        else conflict(old.ws, 4003)
      }
      const maxAge = (p.cloud || hosted ? 12 * 3600 : sessionSeconds) * 1000
      res.cookie('ronda', sid, { ...options, maxAge })
      if (guestSecret && !p.registered) {
        res.cookie('ronda_guest', guestPass(guestSecret, sid, Date.now() + maxAge), { ...options, maxAge })
      } else if (hosted) res.clearCookie('ronda_guest', options)
      res.json({ me: user(p) })
      hub.refresh()
    },
  )

  const history = '/api/history/:game'
  app
    .route(history)
    .get(historyRequest)
    .post(express.json({ limit: '1kb' }), historyRequest)
  async function historyRequest(req: Request, res: Response) {
    const p = store.session(cookie(req))
    if (!p) {
      res.status(401).json({ error: 'Sign in to see history.' })
      return
    }
    const game = req.params.game
    check(typeof game === 'string' && getGame(game)?.published, 'Game unavailable.')
    const write = req.method === 'POST'
    check(
      limits.consume('history:' + req.method + ':' + p.id, write ? 12 : 60, 60_000),
      'Wait a minute before trying again.',
    )
    if (write) {
      const id = req.body?.id
      check(typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id), 'Choose a version.')
      await hub.restore(p.id, game, id)
      res.json({ ok: true })
    } else res.json({ revisions: await store.history(p.id, game) })
  }

  const audio = '/api/audio/:matchId/:id'
  function audioKey(req: Request) {
    const p = store.session(cookie(req))
    check(p, 'Sign in to hear this take.')
    const { matchId, id } = req.params
    check(typeof matchId === 'string' && typeof id === 'string' && /^[\w-]{8,80}$/.test(id))
    const project = hub.audioProject(p.id, matchId, req.method === 'PUT')
    const key = project + '/' + id
    return { p, id, project, key, file: resolve(store.dir, 'audio', digest(key) + '.wav') }
  }
  app.get(audio, async (req, res) => {
    const { key, file, p } = audioKey(req)
    check(limits.consume('read:' + p.id, 180, 10_000))
    check(store.clips.has(key), 'Take unavailable.')
    res.type('audio/wav').send(await readFile(file))
  })
  const atomicBody = express.raw({ limit: 4 * mb, type: () => true })
  const partBody = express.raw({ limit: maxPart, inflate: false, type: () => true })
  app.put(
    audio,
    (req, res, next) => {
      const { p } = audioKey(req)
      const partial = req.headers['content-range'] !== undefined
      const allowed = partial
        ? limits.consume('part:' + p.id, 240, 60_000)
        : limits.consume('record:' + p.id, 20, 60_000)
      check(allowed, 'Wait a minute before uploading more takes.')
      return (partial ? partBody : atomicBody)(req, res, next)
    },
    async (req, res) => {
      const { p, id, key, project, file } = audioKey(req)
      const header = req.headers['content-range']
      let bytes: Buffer = req.body
      const range = header === undefined ? undefined : parseRange(header, bytes)
      const conflict = 'Use a new ID for this take.'
      const saving = pendingClips.get(key)
      if (saving) {
        await saving
        audioKey(req)
      }
      const clip = store.clips.get(key)
      if (clip) {
        check(clip.author === p.id, conflict)
        if (range) {
          check(
            clip.bytes === range.total &&
              (await readFile(file)).subarray(range.start, range.end + 1).equals(bytes),
            conflict,
          )
          res.json({ ok: true, next: clip.bytes, complete: true })
        } else {
          check(Buffer.isBuffer(bytes) && clip.digest === digest(bytes), conflict)
          res.json({ ok: true })
        }
        return
      }
      expireDrafts()
      let draft = drafts.get(key)
      if (draft)
        check(draft.author === p.id && draft.wav.length === (range?.total ?? bytes?.length), conflict)
      if (range) {
        const { start, end, total } = range
        const next = draft?.next ?? 0
        if (start > next || (start < next && end >= next)) {
          res.status(409).json({ error: 'Resume at the specified byte.', next })
          return
        }
        if (!draft) {
          check(limits.consume('record:' + p.id, 20, 60_000), 'Wait a minute before uploading more takes.')
          draft = startDraft(key, p.id, total)
        }
        if (start < next) check(draft.wav.subarray(start, end + 1).equals(bytes), conflict)
        else {
          bytes.copy(draft.wav, start)
          draft.next = end + 1
          draft.until = Date.now() + draftTTL
        }
        if (draft.next < total) {
          res.json({ ok: true, next: draft.next, complete: false })
          return
        }
        bytes = draft.wav
      } else if (draft) {
        check(
          Buffer.isBuffer(bytes) && bytes.subarray(0, draft.next).equals(draft.wav.subarray(0, draft.next)),
          conflict,
        )
      }
      drafts.delete(key)
      check(validAudio(bytes), 'Upload a valid WAV of up to 40 seconds.')
      const hash = digest(bytes)
      const used = [...store.clips.values()]
        .filter((c) => c.project === project)
        .reduce((n, c) => n + c.bytes, 0)
      const pending = uploads.get(project) || 0
      check(
        used + pending + bytes.length <= 64 * mb,
        'Project limit reached (64 MB). Export before continuing.',
      )
      uploads.set(project, pending + bytes.length)
      const commit = async () => {
        await writeFile(file, bytes)
        await store.insertClip({ project, id, author: p.id, bytes: bytes.length, digest: hash })
      }
      const result = commit()
      pendingClips.set(key, result)
      try {
        await result
        res.json(range ? { ok: true, next: bytes.length, complete: true } : { ok: true })
      } finally {
        uploads.set(project, uploads.get(project)! - bytes.length)
        pendingClips.delete(key)
      }
    },
  )
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Unavailable.' }))
  // Static assets are served directly by the Vercel CDN.
  if (hosted) app.use((_req, res) => res.sendStatus(404))
  app.use(express.static(resolve('dist'), { index: 'index.html' }))
  app.get(/.*/, (req, res) => {
    if (!req.accepts('html') || req.path.includes('.')) {
      res.sendStatus(404)
      return
    }
    res.sendFile(resolve('dist', 'index.html'))
  })
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    metrics.errors++
    if (!(err instanceof Rejection))
      console.error('request_error', res.get('X-Request-ID'), err instanceof Error ? err.name : 'unknown')
    const tooLarge = (err as { status?: number })?.status === 413
    res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'File too large.' : message(err), me: null })
  })

  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    const sid = cookie(req)
    if (
      !sameOrigin(req, hosted) ||
      (req.url !== '/ws' && !(hosted && req.url === '/api/ronda')) ||
      !sid ||
      shuttingDown ||
      !limits.consume('upgrade:' + req.socket.remoteAddress, 90, 10_000)
    ) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    let p = store.session(sid)
    if (!p && guestSecret) {
      const expires = guestExpiry(guestSecret, sid, req.headers.cookie || '')
      if (expires && limits.consume('auth:' + req.socket.remoteAddress, 60, 60_000)) {
        p = await store.admitGuest(sid, expires).catch(() => undefined)
      }
    }
    if (!p || shuttingDown || socket.destroyed) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    const id = p.id
    sockets.handleUpgrade(req, socket, head, (ws) => {
      metrics.opened++
      const prev = links.get(id)
      if (prev) conflict(prev.ws, 4001)
      const link = { ws, cookie: sid, last: Date.now() }
      links.set(id, link)
      ws.on('close', () => {
        if (links.get(id) !== link) return
        links.delete(id)
        hub.disconnect(id)
      })
      ws.on('error', () => ws.terminate())
      ws.on('pong', () => {
        link.last = Date.now()
      })
      ws.on('message', (raw, binary) => {
        if (links.get(id) !== link || ws.readyState !== WebSocket.OPEN) return
        if (!store.session(link.cookie)) {
          conflict(ws, 4003)
          return
        }
        // A browser host may need to upload one filtered view per guest when direct paths fail.
        // The larger allowance only applies while this authenticated user is hosting a room.
        const hosting = hub.isPeerHost(id)
        if (
          binary ||
          !limits.consume('total:' + id, hosting ? 900 : 160) ||
          !limits.consume('bytes:' + id, (hosting ? 12 : 2) * mb, 1000, Buffer.byteLength(raw.toString()))
        ) {
          conflict(ws, 1008)
          return
        }
        try {
          const m: ClientMessage = JSON.parse(raw.toString())
          check(m && typeof m.type === 'string')
          if (m.type === 'ping') {
            check(Number.isFinite(m.time))
            ws.send(JSON.stringify({ type: 'pong', time: m.time, now: Date.now() }), { compress: false })
          } else if (m.type === 'game') hub.play(id, m.matchId, m.data)
          else if (m.type === 'peer') hub.peer(id, m.roomId, m.to, m.data)
          else if (m.type === 'peerFinish') hub.peerFinish(id, m.matchId, m.scores)
          else {
            check(limits.consume('hub:' + id, 30), 'Please wait.')
            if (sensitive.has(m.type))
              check(limits.consume(m.type + ':' + id, 12, 10_000), 'Wait a few seconds.')
            hub.action(id, m)
          }
        } catch (err) {
          metrics.errors++
          hub.error(id, message(err))
        }
      })
      hub.connect(
        id,
        liveWriter((json, complete, relay) => {
          if (ws.readyState !== WebSocket.OPEN) return
          if (ws.bufferedAmount > 8 * mb) {
            conflict(ws, 1013)
            return
          }
          ws.send(json, { compress: !!complete || relay }, (error) => {
            if (error) ws.terminate()
            else complete?.()
          })
        }),
      )
    })
  })
  let last = performance.now(),
    accumulator = 0
  const timer = setInterval(() => {
    const t = performance.now()
    accumulator += Math.min(125, t - last)
    last = t
    while (accumulator >= 1000 / 60) {
      hub.tick()
      accumulator -= 1000 / 60
    }
    hub.flush()
  }, 8)
  const expiry = setInterval(() => hub.expire(), 500)
  const heartbeat = setInterval(() => {
    limits.clear()
    expireDrafts()
    for (const link of links.values()) {
      if (Date.now() - link.last > 25_000) {
        link.ws.terminate()
        continue
      }
      if (!store.session(link.cookie)) {
        conflict(link.ws, 4003)
        continue
      }
      if (link.ws.readyState === WebSocket.OPEN) link.ws.ping()
    }
  }, 10_000)
  async function stop() {
    if (shuttingDown) return
    shuttingDown = true
    clearInterval(timer)
    clearInterval(expiry)
    clearInterval(heartbeat)
    drafts.clear()
    hub.shutdown()
    for (const { ws } of links.values()) ws.terminate()
    sockets.close()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await cloud?.close()
    await store.close()
  }
  return { server, hub, stop }
}
