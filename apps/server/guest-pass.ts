import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Player } from '../../packages/game-sdk'

// Everything here lets a second worker go on where another one stopped. All of it is signed with the secret
// that only our own workers know.
function sign(secret: string, text: string) {
  return createHmac('sha256', secret).update(text).digest('hex')
}
function same(a: string, b: string) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
}
const pack = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
const unpack = (text: string) => JSON.parse(Buffer.from(text, 'base64url').toString())

// A guest keeps their id, name and place in the party on every worker. Never authorizes an account.
export function guestPass(secret: string, sid: string, expires: number, { id, handle, name, avatar }: Player) {
  const who = pack([id, handle, name, avatar])
  return `${expires}.${who}.${sign(secret, `guest:${sid}:${expires}:${who}`)}`
}
export function passedGuest(secret: string, sid: string, cookies: string) {
  if (!secret || !sid) return
  const pass = cookies.match(/(?:^|;\s*)ronda_guest=(\d{13})\.([\w-]{1,600})\.([a-f0-9]{64})(?:;|$)/)
  if (!pass) return
  const [, until, who, mac] = pass
  const expires = Number(until)
  if (expires <= Date.now() || !same(mac, sign(secret, `guest:${sid}:${expires}:${who}`))) return
  const [id, handle, name, avatar] = unpack(who)
  return { expires, player: { id, handle, name, avatar } as Player }
}

// Proves that one of our workers gave this cookie to this account. The worker that receives it still asks
// for a fresh Firebase token before it opens anything.
export function accountPass(secret: string, sid: string, key: string, id: string, expires: number) {
  return `${expires}.${key}.${id}.${sign(secret, `account:${sid}:${key}:${id}:${expires}`)}`
}
export function passedAccount(secret: string, sid: string, cookies: string) {
  if (!secret || !sid) return
  const pass = cookies.match(
    /(?:^|;\s*)ronda_account=(\d{13})\.([a-f0-9]{64})\.([a-f0-9-]{36})\.([a-f0-9]{64})(?:;|$)/,
  )
  if (!pass) return
  const [, until, key, id, mac] = pass
  const expires = Number(until)
  if (expires <= Date.now() || !same(mac, sign(secret, `account:${sid}:${key}:${id}:${expires}`))) return
  return { key, id }
}

// A copy of a party that its members carry. Short-lived, since it is handed out again all the time.
const ticketLife = 30 * 60_000
export function ticket(secret: string, doc: object, now = Date.now()) {
  const body = pack({ until: now + ticketLife, doc })
  return body + '.' + sign(secret, 'ticket:' + body)
}
export function openTicket<T>(secret: string, value: unknown, now = Date.now()): T | undefined {
  if (!secret || typeof value !== 'string' || value.length > 64 * 1024) return
  const [body, mac, extra] = value.split('.')
  if (!body || !mac || extra !== undefined || !same(mac, sign(secret, 'ticket:' + body))) return
  const { until, doc } = unpack(body)
  return until > now ? doc : undefined
}
