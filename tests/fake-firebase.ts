// A tiny stand-in for Firebase Auth and Firestore on this computer. The automated tests never touch the real project.
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url')
type Account = { uid: string; email: string; password: string; verified: boolean }
export function makeToken(account: Pick<Account, 'uid' | 'email' | 'verified'>, seconds = 3600) {
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: 'https://securetoken.google.com/ronda-hub',
    aud: 'ronda-hub',
    auth_time: now,
    user_id: account.uid,
    sub: account.uid,
    iat: now,
    exp: now + seconds,
    email: account.email,
    email_verified: account.verified,
    nonce: randomUUID(),
    firebase: { identities: {}, sign_in_provider: 'password' },
  }
  return b64({ alg: 'none', typ: 'JWT' }) + '.' + b64(claims) + '.'
}

// Reads the limits out of the real rules file, so the server and the rules cannot drift apart unnoticed.
export function readRules(file = 'infra/firestore.rules') {
  const text = readFileSync(file, 'utf8')
  const list = (after: string) =>
    [
      ...text
        .slice(text.indexOf(after))
        .match(/\[([^\]]+)\]/)![1]
        .matchAll(/'(\w+)'/g),
    ].map((m) => m[1])
  const sizes = (pattern: RegExp) =>
    Object.fromEntries([...text.matchAll(pattern)].map((m) => [m[1], Number(m[2])]))
  return {
    games: list('saves.keys().hasOnly('),
    only: list('data.keys().hasOnly('),
    all: list('data.keys().hasAll('),
    texts: sizes(/text\(data\.(\w+), (\d+)\)/g),
    slots: sizes(/slot\(saves, '(\w+)', (\d+)\)/g),
  }
}
type Fields = Record<string, any>
export function allowedByRules(fields: Fields, before?: Fields, rules = readRules()) {
  const names = Object.keys(fields)
  const int = (k: string, lo: number, hi = Infinity) =>
    /^-?\d+$/.test(fields[k]?.integerValue ?? '') &&
    Number(fields[k].integerValue) >= lo &&
    Number(fields[k].integerValue) <= hi
  const text = (v: any, max: number) => typeof v?.stringValue === 'string' && [...v.stringValue].length <= max
  const saves = fields.saves?.mapValue?.fields ?? {}
  return (
    names.every((k) => rules.only.includes(k)) &&
    rules.all.every((k) => names.includes(k)) &&
    int('version', 2, 2) &&
    int('rev', 1) &&
    int('updated', 1) &&
    int('avatar', 0, 7) &&
    fields.name.stringValue.length > 0 &&
    Object.entries(rules.texts).every(([k, max]) => text(fields[k], max)) &&
    !!fields.saves.mapValue &&
    Object.entries(saves).every(([game, v]) => rules.games.includes(game) && text(v, rules.slots[game])) &&
    (!before || Number(fields.rev.integerValue) > Number(before.rev.integerValue))
  )
}

export async function fakeFirebase(port = 0) {
  const accounts = new Map<string, Account>()
  const docs = new Map<string, { fields: Fields; updateTime: string }>()
  const log: { kind: 'read' | 'write' | 'mail'; uid: string; status: number }[] = []
  const state = { published: true, offline: false }
  let clock = 0
  const uidOf = (token: string) => {
    try {
      const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
      return claims.exp > Date.now() / 1000 ? (claims.sub as string) : undefined
    } catch {
      return
    }
  }
  const signed = (a: Account) => ({
    kind: 'identitytoolkit',
    localId: a.uid,
    email: a.email,
    idToken: makeToken(a),
    refreshToken: 'refresh.' + a.uid,
    expiresIn: '3600',
    registered: true,
  })
  const record = (a: Account) => ({
    localId: a.uid,
    email: a.email,
    emailVerified: a.verified,
    providerUserInfo: [{ providerId: 'password', email: a.email, federatedId: a.email, rawId: a.email }],
    validSince: '1',
    createdAt: '1700000000000',
    lastLoginAt: '1700000000000',
  })
  const byUid = (uid: unknown) => [...accounts.values()].find((a) => a.uid === uid)
  function auth(path: string, body: any): [number, object] {
    const bad = (message: string): [number, object] => [400, { error: { code: 400, message, errors: [] } }]
    const email = String(body.email ?? '').toLowerCase()
    if (path.endsWith('/token')) {
      const a = byUid(String(body.refresh_token).slice(8))
      if (!a) return bad('INVALID_REFRESH_TOKEN')
      const token = makeToken(a)
      return [
        200,
        {
          access_token: token,
          id_token: token,
          refresh_token: 'refresh.' + a.uid,
          expires_in: '3600',
          token_type: 'Bearer',
          user_id: a.uid,
          project_id: '1',
        },
      ]
    }
    if (path.endsWith('accounts:signUp')) {
      if (accounts.has(email)) return bad('EMAIL_EXISTS')
      if (String(body.password).length < 6)
        return bad('WEAK_PASSWORD : Password should be at least 6 characters')
      const a = { uid: 'uid-' + (accounts.size + 1), email, password: body.password, verified: false }
      accounts.set(email, a)
      return [200, signed(a)]
    }
    if (path.endsWith('accounts:signInWithPassword')) {
      const a = accounts.get(email)
      return a && a.password === body.password ? [200, signed(a)] : bad('INVALID_LOGIN_CREDENTIALS')
    }
    if (path.endsWith('accounts:lookup')) {
      const a = byUid(body.idToken ? uidOf(body.idToken) : body.localId?.[0])
      return [200, { users: a ? [record(a)] : [] }]
    }
    if (path.endsWith('accounts:sendOobCode')) {
      log.push({ kind: 'mail', uid: body.requestType, status: 200 })
      return [200, { email }]
    }
    return [200, {}]
  }
  function firestore(req: IncomingMessage, url: URL, body: any): [number, object] {
    const uid = decodeURIComponent(url.pathname.split('/rondaPlayers/')[1] ?? '')
    const caller = uidOf(String(req.headers.authorization).replace('Bearer ', ''))
    const kind = req.method === 'GET' ? 'read' : 'write'
    const reply = (status: number, name: string, value?: object): [number, object] => {
      log.push({ kind, uid, status })
      return [status, value ?? { error: { code: status, status: name, message: name } }]
    }
    if (!caller) return reply(401, 'UNAUTHENTICATED')
    const old = docs.get(uid)
    if (!state.published || caller !== uid) return reply(403, 'PERMISSION_DENIED')
    if (kind === 'read')
      return old
        ? reply(200, '', { name: url.pathname, ...old })
        : reply(404, 'NOT_FOUND', {
            error: { code: 404, status: 'NOT_FOUND', message: 'Document "x" not found.' },
          })
    if (!allowedByRules(body.fields, old?.fields)) return reply(403, 'PERMISSION_DENIED')
    const stamp = url.searchParams.get('currentDocument.updateTime')
    if (url.searchParams.get('currentDocument.exists') === 'false' && old) return reply(409, 'ALREADY_EXISTS')
    if (stamp && !old) return reply(404, 'NOT_FOUND')
    if (stamp && stamp !== old!.updateTime) return reply(400, 'FAILED_PRECONDITION')
    const doc = { fields: body.fields, updateTime: new Date(1.7e12 + ++clock).toISOString() }
    docs.set(uid, doc)
    return reply(200, '', { name: url.pathname, ...doc })
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://127.0.0.1')
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader(
      'Access-Control-Allow-Headers',
      String(req.headers['access-control-request-headers'] ?? '*'),
    )
    if (req.method === 'OPTIONS') return void res.end()
    let text = ''
    for await (const part of req) text += part
    if (state.offline) return void res.writeHead(503, { 'Content-Type': 'application/json' }).end('{}')
    const form = String(req.headers['content-type']).includes('form-urlencoded')
    const body = form ? Object.fromEntries(new URLSearchParams(text)) : text ? JSON.parse(text) : {}
    const [status, reply] = url.pathname.includes('/documents/')
      ? firestore(req, url, body)
      : auth(url.pathname, body)
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply))
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    accounts,
    docs,
    log,
    state,
    count: (kind: string) => log.filter((l) => l.kind === kind).length,
    add(email: string, password = 'password1', verified = true) {
      const a = { uid: 'uid-' + (accounts.size + 1), email, password, verified }
      accounts.set(email, a)
      return a
    },
    async close() {
      server.close()
      server.closeAllConnections()
    },
  }
}
