import express, { type Request, type Response, type NextFunction } from 'express'
import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import type { ClientMessage } from '../../packages/contracts'
import { getGame } from '../../packages/contracts/catalog'
import { isRecordSave, isSaved, progressOf } from '../../packages/contracts/progress'
import { Hub, identity, type Kept } from './hub'
import {
  check,
  digest,
  hashPassword,
  Rejection,
  sessionSeconds,
  type Store,
  user,
  type Profile,
} from './store'
import { modules } from './registry'
import { liveWriter } from './live'
import type { CloudProfiles } from './cloud'
import { accountPass, guestPass, openTicket, passedAccount, passedGuest, ticket } from './guest-pass'

class Limits {
  private counts = new Map<string, { end: number; n: number }>()
  private flows = new Map<string, { at: number; left: number }>()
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
  // A steady rate with room for a burst. After a stall the network delivers everything at once, and that
  // must not look like an attack.
  flow(key: string, rate: number, seconds: number, cost = 1) {
    const now = Date.now(),
      full = rate * seconds
    const f = this.flows.get(key) ?? { at: now, left: full }
    f.left = Math.min(full, f.left + ((now - f.at) / 1000) * rate) - cost
    f.at = now
    this.flows.set(key, f)
    return f.left >= 0
  }
  clear() {
    const now = Date.now()
    for (const [key, { end }] of this.counts) if (end < now) this.counts.delete(key)
    for (const [key, { at }] of this.flows) if (now - at > 60_000) this.flows.delete(key)
  }
}

function cookie(req: IncomingMessage) {
  return req.headers.cookie?.match(/(?:^|;\s*)ronda=([0-9a-f]{64})(?:;|$)/)?.[1] ?? ''
}
// Render tells its services their own public address.
const publicOrigin = () => process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL
function sameOrigin(req: IncomingMessage, hosted: boolean) {
  const origin = req.headers.origin
  if (!origin) return false
  if (publicOrigin()) return origin === publicOrigin()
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
  'suggest',
  'rejoin',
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
const cookieHours = 12
const loopback = (address = '') => /^(127\.|::1$|::ffff:127\.)/.test(address)
type Link = { ws: WebSocket; cookie: string; last: number; since: number }
// Vercel ends every connection after five minutes, and everything in this process may go with it.
const renewal = 220_000

export function service(store: Store, cloud?: CloudProfiles, { hosted = false, lan = false, renewAfter = renewal } = {}) {
  const hub = new Hub(store, modules, cloud, hosted || lan)
  const guestSecret = (hosted && process.env.RONDA_GUEST_SECRET) || ''
  if (guestSecret)
    hub.keeper = {
      // No shared disk here, so the members carry the copy.
      save: (doc) => {
        const copy = ticket(guestSecret, doc)
        for (const id of doc.members) hub.online.get(id)?.({ type: 'keep', id: doc.id, ticket: copy })
      },
      drop() {},
    }
  else if (!hosted)
    hub.keeper = {
      save: (doc) => store.keepTogether(doc.id, doc),
      drop: (id) => store.dropTogether(id),
    }
  // Behind a proxy every connection comes from the proxy itself.
  const proxied = hosted || publicOrigin()?.startsWith('https://') === true
  function address(req: IncomingMessage) {
    const sent = proxied && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()
    return sent || req.socket.remoteAddress
  }
  if (cloud) {
    cloud.onChange = () => hub.refresh()
    cloud.onNotice = (id, text) => hub.tell(id, text)
    cloud.onToken = (id) => hub.online.get(id)?.({ type: 'token' })
  }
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
  const hello = JSON.stringify({ type: 'hello', server: randomUUID() })
  const limits = new Limits()
  const metrics = { requests: 0, errors: 0, opened: 0 }
  const secure = proxied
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
  // An account whose progress is no longer loaded needs a fresh token before it can go on.
  function signedIn(sid: string) {
    const p = store.session(sid)
    return p?.cloud && !cloud?.has(p.id) ? undefined : p
  }
  // Also knows a guest whose session started on another worker.
  function recognize(req: IncomingMessage) {
    const sid = cookie(req),
      p = signedIn(sid)
    if (p) return p
    const pass = passedGuest(guestSecret, sid, req.headers.cookie || '')
    if (pass && limits.consume('auth:' + address(req), 60, 60_000))
      return store.admitGuest(sid, pass.expires, pass.player)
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
    const p = recognize(req)
    res.json({ me: p ? user(p) : null })
  })
  const authLimit = (req: Request, res: Response, next: NextFunction) => {
    if (!limits.consume('auth:' + address(req), 60, 60_000)) {
      res.status(429).json({ error: 'Wait a minute and try again.' })
      return
    }
    next()
  }
  let pendingLogin = 0
  const options = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' }
  async function openSession(res: Response, p: Profile, existing: string, old?: Link, upgrade?: string) {
    const sid = await store.issue(p, existing, upgrade)
    if (old) {
      if (upgrade) old.cookie = sid
      else conflict(old.ws, 4003)
    }
    const maxAge = (p.cloud || hosted ? cookieHours * 3600 : sessionSeconds) * 1000
    res.cookie('ronda', sid, { ...options, maxAge })
    if (hosted) {
      const until = Date.now() + maxAge,
        key = p.cloud && cloud?.key(p.id),
        sent = res.req.headers.cookie ?? ''
      const passes = {
        ronda_guest: guestSecret && !p.registered && guestPass(guestSecret, sid, until, p),
        ronda_account: guestSecret && key && accountPass(guestSecret, sid, key, p.id, until),
      }
      for (const [name, pass] of Object.entries(passes))
        if (pass) res.cookie(name, pass, { ...options, maxAge })
        else if (sent.includes(name + '=')) res.clearCookie(name, options)
    }
    hub.refresh()
  }
  function linkOf(sid: string, p?: Profile) {
    const link = p && links.get(p.id)
    return link?.cookie === sid ? link : undefined
  }
  app.post(
    ['/api/guest', '/api/logout', ...(lan ? [] : ['/api/login', '/api/register'])],
    authLimit,
    express.json({ limit: '4kb' }),
    async (req, res) => {
      const existing = cookie(req),
        current = signedIn(existing),
        old = linkOf(existing, current)
      if (req.path === '/api/logout') {
        if (current?.cloud) hub.leaveRoom(current.id)
        await store.logout(existing)
        if (old) conflict(old.ws, 4003)
        if (current?.cloud)
          await (store.hasSession(current.id) ? cloud?.flush(current.id) : cloud?.release(current.id))
        for (const name of hosted ? ['ronda', 'ronda_guest', 'ronda_account'] : ['ronda'])
          res.clearCookie(name, options)
        res.json({ me: null })
        return
      }
      const { name, avatar, handle, password } = req.body || {}
      let p, upgrade: string | undefined
      if (req.path === '/api/guest') {
        const guest = identity(name, avatar)
        p = await store.guest(guest.name, guest.avatar)
      } else {
        check(pendingLogin < 3, 'Too many attempts. Try again shortly.')
        pendingLogin++
        try {
          check(typeof password === 'string' && password.length <= 128)
          if (req.path === '/api/register') {
            check(current && !current.registered, 'Continue as a guest.')
            p = current
            upgrade = await hashPassword(password)
            check(p === store.session(existing), 'Session expired.')
          } else {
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
      await openSession(res, p, existing, old, upgrade)
      res.json({ me: user(p) })
    },
  )

  if (cloud) {
    app.get('/api/firebase/config', (_req, res) => {
      const at = server.address()
      const localhost =
        !hosted &&
        !process.env.APP_ORIGIN &&
        !!at &&
        typeof at === 'object' &&
        /^(127\.0\.0\.1|0\.0\.0\.0|::1?)$/.test(at.address)
      res.json({ apiKey: cloud.backend.apiKey, test: cloud.backend.test, localhost })
    })
    // Exchange a Firebase ID token for this site's own HttpOnly session, or renew the one it has.
    app.post('/api/firebase', authLimit, express.json({ limit: '6kb' }), async (req, res) => {
      check(secure || loopback(req.socket.remoteAddress), 'Accounts need a secure (https) address.')
      const existing = cookie(req),
        current = signedIn(existing),
        old = linkOf(existing, current)
      const { idToken, name, avatar } = req.body || {}
      check(typeof idToken === 'string' && idToken.length > 0 && idToken.length <= 4096)
      check(
        // Behind a proxy everybody can share one address, and authLimit already covers those.
        !current || limits.consume('cloud:' + current.id, 12, 60_000),
        'Wait a minute before signing in again.',
      )
      if (current?.registered) {
        // Only the same Firebase user can renew it. Anybody else has to sign out first.
        check(current.cloud, 'Sign out of your current account first.')
        await cloud.refresh(current.id, idToken)
        store.extend(existing)
        res.json({ me: user(current) })
        return
      }
      check(!current || !hub.snapshot(current.id).room, 'Leave your room first, then sign in.')
      const fallback = name === undefined ? undefined : identity(name, avatar)
      const prior = passedAccount(guestSecret, existing, req.headers.cookie || '')
      if (prior) store.claim(prior.key, prior.id)
      const { profile, fresh, offer } = await cloud.login(store, idToken, current, fallback)
      await openSession(res, profile, existing, old)
      res.json({ me: user(profile), fresh, offer: offer || undefined })
    })
    const account = (req: Request, res: Response, next: NextFunction) => {
      const p = signedIn(cookie(req))
      if (!p?.cloud) {
        res.status(401).json({ error: 'Sign in to sync your progress.' })
        return
      }
      check(limits.consume('progress:' + p.id, 60, 60_000), 'Wait a minute before syncing again.')
      res.locals.id = p.id
      next()
    }
    app.post('/api/carry', account, express.json({ limit: '1kb' }), (req, res) => {
      check(typeof req.body?.guest === 'boolean')
      cloud.carry(res.locals.id, req.body.guest)
      res.json({ ok: true })
    })
    app.get('/api/progress', account, (_req, res) => {
      const saves = Object.entries(cloud.saves(res.locals.id)).filter(([game]) => isRecordSave(game))
      res.json({ saves: Object.fromEntries(saves) })
    })
    app.get('/api/progress/:game', account, (req, res) => {
      const game = String(req.params.game)
      check(isSaved(game), 'This game has no saved progress.')
      res.json({ saves: { [game]: cloud.load(res.locals.id, game) } })
    })
    app.post('/api/progress/:game', account, express.json({ limit: '48kb' }), (req, res) => {
      const id: string = res.locals.id,
        game = String(req.params.game)
      check(isSaved(game), 'This game has no saved progress.')
      const { data, seen } = req.body || {}
      check(seen === undefined || Number.isSafeInteger(seen))
      const stored = cloud.load(id, game)
      // This browser started from an older copy and another device has more progress. Keep that one.
      if (stored && stored.at !== seen && progressOf(game, stored.data) > progressOf(game, data)) {
        res.json({ newer: stored })
        return
      }
      const at = cloud.save(id, game, data)
      if (at) res.json({ at })
      else res.status(422).json({ error: 'This save is not valid.' })
    })
  }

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
      !limits.consume('upgrade:' + address(req), 90, 10_000)
    ) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    const p = recognize(req)
    const account = !p && cloud ? passedAccount(guestSecret, sid, req.headers.cookie || '') : undefined
    if ((!p && !account) || shuttingDown || socket.destroyed) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    const id = p?.id
    sockets.handleUpgrade(req, socket, head, (ws) => {
      metrics.opened++
      if (id) attach(ws, id, sid)
      else awaitAccount(ws, sid, account!)
    })
  })
  // This worker has never seen the account. Its browser proves who it is with a fresh token.
  function awaitAccount(ws: WebSocket, sid: string, { key, id }: { key: string; id: string }) {
    store.claim(key, id)
    let early: unknown
    const timer = setTimeout(() => ws.close(4003), 20_000)
    ws.on('close', () => clearTimeout(timer))
    ws.on('error', () => ws.terminate())
    const answer = async (raw: unknown) => {
      let m: ClientMessage
      try {
        m = JSON.parse(String(raw))
      } catch {
        ws.terminate()
        return
      }
      // The browser says which party it was in right away. That has to wait until we know who it is.
      if (m?.type === 'resume') early = raw
      if (m?.type !== 'token' || typeof m.idToken !== 'string' || m.idToken.length > 4096) return
      ws.off('message', answer)
      try {
        const { profile } = await cloud!.login(store, m.idToken, undefined)
        check(cloud!.key(profile.id) === key)
        clearTimeout(timer)
        if (ws.readyState !== WebSocket.OPEN || shuttingDown) return
        store.adopt(sid, profile)
        attach(ws, profile.id, sid, true)
        if (early) ws.emit('message', early, false)
      } catch {
        ws.close(4003)
      }
    }
    ws.on('message', answer)
    ws.send(hello)
    ws.send(JSON.stringify({ type: 'token' }))
  }
  async function renew(link: Link, id: string, idToken: string) {
    try {
      await cloud!.refresh(id, idToken)
      store.extend(link.cookie)
    } catch (err) {
      hub.error(id, message(err))
    }
  }
  function attach(ws: WebSocket, id: string, sid: string, known = false) {
    const prev = links.get(id)
    if (prev) conflict(prev.ws, 4001)
    const link: Link = { ws, cookie: sid, last: Date.now(), since: Date.now() }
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
      link.last = Date.now()
      if (!store.session(link.cookie)) {
        conflict(ws, 4003)
        return
      }
      // A browser host may need to upload one filtered view per guest when direct paths fail.
      // The larger allowance only applies while this authenticated user is hosting a room.
      const hosting = hub.isPeerHost(id)
      if (
        binary ||
        !limits.flow('total:' + id + hosting, hosting ? 900 : 240, 8) ||
        !limits.flow('bytes:' + id + hosting, (hosting ? 12 : 2) * mb, 4, (raw as Buffer).length)
      ) {
        conflict(ws, 1008)
        return
      }
      try {
        const m: ClientMessage = JSON.parse(raw.toString())
        check(m && typeof m.type === 'string')
        if (m.type === 'seen') writer.seen(m.n)
        else if (m.type === 'resume') {
          check(Array.isArray(m.tickets) && m.tickets.length <= 4 && limits.consume('resume:' + id, 12, 30_000))
          for (const copy of m.tickets) {
            const doc = openTicket<Kept>(guestSecret, copy)
            if (doc) hub.revive(doc, id)
          }
          ws.send(JSON.stringify({ type: 'resumed' }))
          hub.refresh()
        } else if (m.type === 'ping') {
          check(Number.isFinite(m.time))
          ws.send(JSON.stringify({ type: 'pong', time: m.time, now: Date.now() }), { compress: false })
        } else if (m.type === 'token') {
          check(cloud?.has(id) && typeof m.idToken === 'string' && m.idToken.length <= 4096)
          check(limits.consume('token:' + id, 6, 60_000), 'Please wait.')
          void renew(link, id, m.idToken)
        } else if (m.type === 'game') {
          // The last moves of a player arrive after their match has closed. They mean nothing anymore.
          if (hub.playing(id, m.matchId)) hub.play(id, m.matchId, m.data)
        } else if (m.type === 'peer') {
          // Likewise for packets between a host and a player after one of them has left.
          if (hub.together(id, m.to, m.roomId)) hub.peer(id, m.roomId, m.to, m.data)
        } else if (m.type === 'peerFinish') {
          if (hub.playing(id, m.matchId)) hub.peerFinish(id, m.matchId, m.scores)
        } else {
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
    const writer = liveWriter((json, complete, relay) => {
      if (ws.readyState !== WebSocket.OPEN) return
      if (ws.bufferedAmount > 8 * mb) {
        conflict(ws, 1013)
        return
      }
      ws.send(json, { compress: !!complete || relay }, (error) => {
        if (error) ws.terminate()
        else complete?.()
      })
    })
    if (!known) ws.send(hello)
    hub.connect(id, writer)
  }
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
  const search = setInterval(() => {
    if (hosted) for (const id of hub.parted()) links.get(id)?.ws.send(JSON.stringify({ type: 'renew', seek: true }))
  }, 4000)
  let beats = 0
  const heartbeat = setInterval(() => {
    limits.clear()
    expireDrafts()
    if (hosted && ++beats % 30 === 0) hub.keepAll()
    for (const link of links.values()) {
      if (Date.now() - link.last > 25_000) {
        link.ws.terminate()
        continue
      }
      if (!store.session(link.cookie)) {
        conflict(link.ws, 4003)
        continue
      }
      if (link.ws.readyState !== WebSocket.OPEN) continue
      link.ws.ping()
      if (hosted && Date.now() - link.since > renewAfter) link.ws.send(JSON.stringify({ type: 'renew' }))
    }
    cloud?.sweep((id) => links.has(id))
  }, Math.min(10_000, renewAfter))
  async function stop() {
    if (shuttingDown) return
    shuttingDown = true
    clearInterval(timer)
    clearInterval(expiry)
    clearInterval(heartbeat)
    clearInterval(search)
    drafts.clear()
    hub.keeper = undefined
    hub.shutdown()
    for (const { ws } of links.values()) ws.terminate()
    sockets.close()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await cloud?.close()
    await store.close()
  }
  return { server, hub, stop }
}
