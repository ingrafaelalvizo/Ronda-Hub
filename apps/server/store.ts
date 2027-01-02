import { PGlite } from '@electric-sql/pglite'
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Player, Score } from '../../packages/game-sdk'
import type { Stats, User } from '../../packages/contracts'
import { careerPart, careerSaves, playerSaves } from '../../packages/contracts/progress'

const schema = `
CREATE TABLE IF NOT EXISTS users(
  id uuid PRIMARY KEY, handle text UNIQUE NOT NULL, name text NOT NULL, avatar integer NOT NULL,
  password text, favorites jsonb NOT NULL DEFAULT '[]', recent jsonb NOT NULL DEFAULT '[]',
  social jsonb NOT NULL DEFAULT '{}'
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_key text UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS cloud_copy jsonb;
CREATE TABLE IF NOT EXISTS sessions(
 hash text PRIMARY KEY, player uuid REFERENCES users ON DELETE CASCADE, expires bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS reports(
 id bigserial PRIMARY KEY, reported_at timestamptz DEFAULT now(), sender uuid REFERENCES users,
 target uuid REFERENCES users, reason text NOT NULL, reviewed boolean DEFAULT false
);
CREATE TABLE IF NOT EXISTS results(
 match uuid NOT NULL, player uuid REFERENCES users, game text NOT NULL,
 points integer NOT NULL, detail text NOT NULL, recorded timestamptz DEFAULT now(),
 PRIMARY KEY(match,player)
);
CREATE TABLE IF NOT EXISTS rewards(
 match uuid NOT NULL, player uuid REFERENCES users, concept text NOT NULL,
 PRIMARY KEY(match,player,concept)
);
CREATE TABLE IF NOT EXISTS together(
 id uuid PRIMARY KEY, saved timestamptz NOT NULL DEFAULT now(), document jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS projects(
 owner uuid REFERENCES users, game text NOT NULL, revision bigint GENERATED ALWAYS AS IDENTITY,
 saved timestamptz DEFAULT now(), document jsonb NOT NULL, PRIMARY KEY(owner,game,revision)
);
CREATE TABLE IF NOT EXISTS clips(
 project text NOT NULL, id text NOT NULL, author uuid REFERENCES users, bytes int NOT NULL,
 digest text NOT NULL, PRIMARY KEY(project,id)
);
`

export class Rejection extends Error {}
export function check(ok: unknown, message = 'Invalid action.'): asserts ok {
  if (!ok) throw new Rejection(message)
}

export type Profile = User & { friends: string[]; incoming: string[]; blocked: string[]; muted: string[] }
export function player({ id, name, handle, avatar }: Player): Player {
  return { id, name, handle, avatar }
}
function blank(who: Player, account = false): Profile {
  return {
    ...player(who),
    registered: account,
    cloud: account,
    stats: {},
    favorites: [],
    recent: [],
    friends: [],
    incoming: [],
    blocked: [],
    muted: [],
  }
}
export function user(p: Profile): User {
  return {
    ...player(p),
    registered: p.registered,
    cloud: p.cloud || undefined,
    favorites: p.favorites,
    recent: p.recent,
    stats: p.stats,
  }
}
export function digest(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex')
}
export function token() {
  return randomBytes(32).toString('hex')
}
function derive(value: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(value, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
}
export async function hashPassword(value: string) {
  check(
    typeof value === 'string' && value.length >= 8 && value.length <= 128,
    'Use a password of 8 to 128 characters.',
  )
  const salt = token()
  return salt + '.' + (await derive(value, salt)).toString('hex')
}

export type Clip = { id: string; project: string; author: string; bytes: number; digest: string }
type Stored = Player & {
  registered: boolean
  favorites: string[]
  recent: string[]
  social: Partial<Profile>
}
export const sessionSeconds = 90 * 24 * 3600
// A cloud session ends this long after its last fresh Firebase token. The browser renews it every 45 minutes.
export const cloudSeconds = 4 * 3600
// Per-player saves live next to the projects, under a name that no game can have.
const own = (game: string) => game + '#me'
export class Store {
  users = new Map<string, Profile>()
  projects = new Map<string, unknown>()
  clips = new Map<string, Clip>()
  db: PGlite
  dir: string
  private writing = Promise.resolve()
  private scheduled = new Map<string, { timer: NodeJS.Timeout; write: () => void }>()
  private restoring = new Set<string>()
  private sessionCache = new Map<string, { player: string; expires: number }>()
  private recorded = new Set<string>()
  private claims = new Map<string, string>()
  private parties = new Map<string, string>()
  failures = 0
  onError = (_ids: string[]) => {}
  // The playtest bench passes an in-memory database to skip disk setup.
  constructor(dir = process.env.DATA_DIR || 'data', db?: PGlite) {
    this.dir = resolve(dir)
    mkdirSync(resolve(this.dir, 'audio'), { recursive: true })
    this.db = db ?? new PGlite(resolve(this.dir, 'pg'))
  }
  async init() {
    await this.db.exec(schema)
    await this.db.query('DELETE FROM sessions WHERE expires <= $1', [Date.now()])
    const users = await this.db.query<Stored>(
      'SELECT id,name,avatar,handle,(password IS NOT NULL OR firebase_key IS NOT NULL) AS registered,firebase_key IS NOT NULL AS cloud,favorites,recent,social FROM users',
    )
    for (const { social, ...p } of users.rows)
      this.users.set(p.id, { ...p, stats: {}, friends: [], incoming: [], blocked: [], muted: [], ...social })
    for (const s of (
      await this.db.query<{ hash: string; player: string; expires: string }>('SELECT * FROM sessions')
    ).rows)
      this.sessionCache.set(s.hash, { player: s.player, expires: Number(s.expires) })
    const results = await this.db.query<{
      match: string
      id: string
      game: string
      points: number
      detail: string
    }>('SELECT match,player AS id,game,points,detail FROM results ORDER BY recorded')
    for (const row of results.rows) this.addScore(row.match, row.game, row)
    const docs = await this.db.query<{ owner: string; game: string; document: unknown }>(
      'SELECT DISTINCT ON(owner,game) owner,game,document FROM projects ORDER BY owner,game,revision DESC',
    )
    for (const row of docs.rows) this.projects.set(row.owner + '/' + row.game, row.document)
    for (const clip of (await this.db.query<Clip>('SELECT * FROM clips')).rows)
      this.clips.set(clip.project + '/' + clip.id, clip)
  }
  byHandle(handle: string) {
    return Array.from(this.users.values()).find(
      (p) => p.handle === handle.trim().replace(/^@/, '').toLowerCase(),
    )
  }
  session(cookie: string) {
    const s = this.sessionCache.get(digest(cookie))
    if (s && s.expires > Date.now()) return this.users.get(s.player)
  }
  // Another worker created this guest and signed who they are. They stay the same player here.
  admitGuest(cookie: string, expires: number, who: Player) {
    if (this.recall(who).registered) return
    const hash = digest(cookie)
    if (!this.sessionCache.has(hash)) this.sessionCache.set(hash, { player: who.id, expires })
    return this.session(cookie)
  }
  // Somebody this server has not met yet, known from a copy that one of our servers signed or stored.
  recall(who: Player) {
    const known = this.users.get(who.id)
    if (known) return known
    const p = blank(who)
    this.users.set(p.id, p)
    this.persist([p.id], () =>
      this.db.query(
        'INSERT INTO users(id,name,avatar,handle) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [p.id, p.name, p.avatar, p.handle],
      ),
    )
    return p
  }
  // The account behind this key is already known under this id on another worker.
  claim(key: string, id: string) {
    this.claims.set(key, id)
  }
  // Parties and rooms, so that a restart or an update does not break them up.
  async together<T>(maxAge: number) {
    await this.db.query('DELETE FROM together WHERE saved < now() - $1 * interval \'1 millisecond\'', [maxAge])
    return (await this.db.query<{ document: T }>('SELECT document FROM together')).rows.map((r) => r.document)
  }
  keepTogether(id: string, doc: object) {
    const json = JSON.stringify(doc)
    this.parties.set(id, json)
    this.burst('together/' + id, 250, () => {
      const latest = this.parties.get(id)
      if (!latest) return
      this.persist([], () =>
        this.db.query(
          'INSERT INTO together(id,document) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET document=$2,saved=now()',
          [id, latest],
        ),
      )
    })
  }
  dropTogether(id: string) {
    this.parties.delete(id)
    this.persist([], () => this.db.query('DELETE FROM together WHERE id=$1', [id]))
  }
  async logout(cookie: string) {
    const key = digest(cookie)
    this.sessionCache.delete(key)
    await this.db.query('DELETE FROM sessions WHERE hash=$1', [key])
  }
  // Another worker issued this cookie. The caller has verified who it belongs to.
  adopt(cookie: string, p: Profile) {
    this.sessionCache.set(digest(cookie), { player: p.id, expires: Date.now() + cloudSeconds * 1000 })
  }
  extend(cookie: string) {
    const s = this.sessionCache.get(digest(cookie))
    if (s && this.users.get(s.player)?.cloud) s.expires = Date.now() + cloudSeconds * 1000
  }
  async cloudUser(key: string) {
    const row = (
      await this.db.query<{ id: string; cloud_copy: unknown }>(
        'SELECT id,cloud_copy FROM users WHERE firebase_key=$1',
        [key],
      )
    ).rows[0]
    const profile = row && this.users.get(row.id)
    return profile && { profile, copy: row.cloud_copy }
  }
  // The guest row becomes the account. Old guest cookies must never open it.
  async adoptGuest(p: Profile, key: string) {
    const changed = await this.db.transaction(async (tx) => {
      const { rows } = await tx.query(
        'UPDATE users SET firebase_key=$2 WHERE id=$1 AND password IS NULL AND firebase_key IS NULL RETURNING id',
        [p.id, key],
      )
      if (rows.length) await tx.query('DELETE FROM sessions WHERE player=$1', [p.id])
      return rows.length > 0
    })
    if (!changed) return
    p.registered = true
    p.cloud = true
    this.revoke(p.id)
    return p
  }
  hasSession(id: string) {
    return [...this.sessionCache.values()].some((s) => s.player === id && s.expires > Date.now())
  }
  private revoke(id: string) {
    for (const [key, v] of this.sessionCache) if (v.player === id) this.sessionCache.delete(key)
  }
  keepCloud(id: string, copy: () => string) {
    this.burst('cloud/' + id, 1000, () => {
      const json = copy()
      this.persist([id], () => this.db.query('UPDATE users SET cloud_copy=$2 WHERE id=$1', [id, json]))
    })
  }
  progress(id: string, game: string) {
    return this.projects.get(id + '/' + own(game))
  }
  saveProgress(id: string, game: string, doc: unknown) {
    this.save(id, own(game), doc)
  }
  // What a guest hosted on this server so far, in the form an account can hold.
  careers(id: string) {
    const found: Record<string, unknown> = {}
    for (const game of careerSaves) {
      const part = careerPart(game, this.projects.get(id + '/' + game))
      if (part) found[game] = part
    }
    for (const game of playerSaves) {
      const world = this.projects.get(id + '/' + game) as { players?: Record<string, unknown> } | undefined
      const mine =
        this.progress(id, game) ??
        (world?.players && Object.hasOwn(world.players, id) ? world.players[id] : undefined)
      if (mine) found[game] = mine
    }
    return found
  }
  async guest(name: string, avatar: number, firebaseKey?: string) {
    const claimed = firebaseKey && this.claims.get(firebaseKey)
    const met = claimed && this.users.get(claimed)
    if (met) {
      await this.writing // the row of a recalled player
      const p = await this.adoptGuest(met, firebaseKey!)
      if (p) return Object.assign(p, { name, avatar })
    }
    const id = claimed && !met ? claimed : randomUUID(),
      handle = 'p' + randomBytes(4).toString('hex')
    const profile = blank({ id, name, avatar, handle }, !!firebaseKey)
    await this.db.query('INSERT INTO users(id,name,avatar,handle,firebase_key) VALUES($1,$2,$3,$4,$5)', [
      id,
      name,
      avatar,
      handle,
      firebaseKey ?? null,
    ])
    this.users.set(id, profile)
    return profile
  }
  async issue(p: Profile, old: string, upgrade?: string) {
    const cookie = token(),
      hash = digest(cookie),
      expires = Date.now() + 1000 * (p.cloud ? cloudSeconds : sessionSeconds)
    await this.db.transaction(async (tx) => {
      if (upgrade) {
        const updated = await tx.query(
          'UPDATE users SET password=$2 WHERE id=$1 AND password IS NULL AND firebase_key IS NULL RETURNING id',
          [p.id, upgrade],
        )
        check(updated.rows.length, 'This account already has a password.')
        await tx.query('DELETE FROM sessions WHERE player=$1', [p.id])
      }
      await tx.query('DELETE FROM sessions WHERE hash=$1', [digest(old)])
      // A restart requires fresh Firebase authentication before any cloud access.
      if (!p.cloud)
        await tx.query('INSERT INTO sessions(hash,player,expires) VALUES($1,$2,$3)', [hash, p.id, expires])
    })
    if (upgrade) {
      p.registered = true
      this.revoke(p.id)
    }
    this.sessionCache.delete(digest(old))
    this.sessionCache.set(hash, { player: p.id, expires })
    return cookie
  }
  async login(handle: string, value: string) {
    const p = this.byHandle(handle)
    const row = (
      await this.db.query<{ password: string | null }>('SELECT password FROM users WHERE handle=$1', [
        p?.handle ?? '',
      ])
    ).rows[0]
    const [salt, stored] = row?.password?.split('.') || [token(), '']
    const hash = await derive(value, salt)
    check(p && stored && timingSafeEqual(hash, Buffer.from(stored, 'hex')), 'Incorrect ID or password.')
    return p
  }
  // Capture each mutation before the next event, commit in order. Retry transient failures.
  private persist(ids: string[], run: () => Promise<unknown>) {
    this.writing = this.writing.then(async () => {
      for (let n = 0; n < 3; n++) {
        try {
          await run()
          return
        } catch {
          this.failures++
          if (n < 2) await new Promise((resolve) => setTimeout(resolve, 75 * (n + 1)))
        }
      }
      console.error('storage_write_failed')
      this.onError(ids)
    })
  }
  update(...profiles: Profile[]) {
    const changes = profiles.map(
      ({ id, name, avatar, favorites, recent, friends, incoming, blocked, muted }) => [
        id,
        name,
        avatar,
        JSON.stringify(favorites),
        JSON.stringify(recent),
        JSON.stringify({ friends, incoming, blocked, muted }),
      ],
    )
    this.persist(
      profiles.map((p) => p.id),
      () =>
        this.db.transaction(async (tx) => {
          for (const params of changes)
            await tx.query(
              'UPDATE users SET name=$2,avatar=$3,favorites=$4,recent=$5,social=$6 WHERE id=$1',
              params,
            )
        }),
    )
  }
  report(from: string, to: string, reason: string) {
    this.persist([from], () =>
      this.db.query('INSERT INTO reports(sender,target,reason) VALUES ($1,$2,$3)', [from, to, reason]),
    )
  }
  private addScore(match: string, game: string, { id, points, detail }: Score) {
    const p = this.users.get(id)
    if (!p || this.recorded.has(match + '/' + id)) return
    this.recorded.add(match + '/' + id)
    const prev = p.stats[game]
    const stats: Stats = {
      played: (prev?.played || 0) + 1,
      best: Math.max(points, prev?.best ?? points),
      last: points,
      detail,
      achievements: prev?.achievements || [],
    }
    const reward = stats.played === 1 ? 'First round' : stats.played === 10 ? 'Ten rounds' : null
    if (reward) stats.achievements = [...stats.achievements, reward]
    p.stats[game] = stats
    return { reward }
  }
  result(match: string, game: string, scores: Score[]) {
    for (const score of scores) {
      const earned = this.addScore(match, game, score)
      if (!earned) continue
      this.persist([score.id], () =>
        this.db.transaction(async (tx) => {
          await tx.query(
            'INSERT INTO results(match,player,game,points,detail) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
            [match, score.id, game, score.points, score.detail],
          )
          if (earned.reward)
            await tx.query(
              'INSERT INTO rewards(match,player,concept) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
              [match, score.id, earned.reward],
            )
        }),
      )
    }
  }
  save(owner: string, game: string, doc: unknown) {
    const json = JSON.stringify(doc)
    check(json.length < 8 * 1024 * 1024, 'Project too large.')
    const key = owner + '/' + game
    this.projects.set(key, JSON.parse(json))
    // Preserve the latest snapshot in a short burst, e.g. a mixer slider gesture.
    this.burst(key, 120, () => {
      const revision = JSON.stringify(this.projects.get(key))
      this.persist([owner], () => this.appendRevision(owner, game, revision))
    })
  }
  private burst(key: string, ms: number, run: () => void) {
    if (this.scheduled.has(key)) return
    const write = () => {
      this.scheduled.delete(key)
      run()
    }
    this.scheduled.set(key, { timer: setTimeout(write, ms), write })
  }
  private appendRevision(owner: string, game: string, json: string) {
    return this.db.transaction(async (tx) => {
      await tx.query('INSERT INTO projects(owner,game,document) VALUES ($1,$2,$3)', [owner, game, json])
      await tx.query(
        'DELETE FROM projects WHERE owner=$1 AND game=$2 AND revision NOT IN (SELECT revision FROM projects WHERE owner=$1 AND game=$2 ORDER BY revision DESC LIMIT 20)',
        [owner, game],
      )
    })
  }
  private async flushProject(key: string) {
    const pending = this.scheduled.get(key)
    if (pending) {
      clearTimeout(pending.timer)
      pending.write()
    }
    await this.writing
  }
  async history(owner: string, game: string) {
    await this.flushProject(owner + '/' + game)
    const result = await this.db.query<{ id: string; at: Date; title: string }>(
      "SELECT revision::text AS id,saved AS at,COALESCE(document->>'title','Proyecto') AS title FROM projects WHERE owner=$1 AND game=$2 ORDER BY revision DESC LIMIT 20",
      [owner, game],
    )
    return result.rows.map(({ id, at, title }) => ({ id, at: new Date(at).toISOString(), title }))
  }
  isRestoring(owner: string, game: string) {
    return this.restoring.has(owner + '/' + game)
  }
  async restore(owner: string, game: string, id: string) {
    const key = owner + '/' + game
    check(!this.restoring.has(key), 'Restore in progress. Please wait.')
    this.restoring.add(key)
    try {
      await this.flushProject(key)
      const row = (
        await this.db.query<{ document: Record<string, unknown> }>(
          'SELECT document FROM projects WHERE owner=$1 AND game=$2 AND revision::text=$3',
          [owner, game, id],
        )
      ).rows[0]
      const current = this.projects.get(key) as Record<string, unknown> | undefined
      check(row && current, 'Version unavailable. Refresh your history.')
      // A content rollback must never restore a previous grant of permission.
      const document = { ...row.document }
      for (const field of ['exportOK', 'listeners']) {
        if (Object.hasOwn(current, field)) document[field] = current[field]
        else delete document[field]
      }
      await this.appendRevision(owner, game, JSON.stringify(document))
      this.projects.set(key, document)
    } finally {
      this.restoring.delete(key)
    }
  }
  async insertClip(c: Clip) {
    await this.db.query('INSERT INTO clips(project,id,author,bytes,digest) VALUES ($1,$2,$3,$4,$5)', [
      c.project,
      c.id,
      c.author,
      c.bytes,
      c.digest,
    ])
    this.clips.set(c.project + '/' + c.id, c)
  }
  async close() {
    for (const { timer, write } of this.scheduled.values()) {
      clearTimeout(timer)
      write()
    }
    await this.writing
    await this.db.close()
  }
}
