import { createHmac, timingSafeEqual } from 'node:crypto'

// A second worker can admit a guest whose login ran elsewhere. Never authorizes an account.
export function guestPass(secret: string, sid: string, expires: number) {
  const mac = createHmac('sha256', secret)
    .update('guest:' + sid + ':' + expires)
    .digest('hex')
  return expires + '.' + mac
}

// Proves that one of our workers gave this cookie to this account. The worker that receives it still asks
// for a fresh Firebase token before it opens anything.
export function accountPass(secret: string, sid: string, key: string, expires: number) {
  const mac = createHmac('sha256', secret)
    .update('account:' + sid + ':' + key + ':' + expires)
    .digest('hex')
  return expires + '.' + key + '.' + mac
}
export function passedAccount(secret: string, sid: string, cookies: string) {
  if (!secret || !sid) return
  const pass = cookies.match(/(?:^|;\s*)ronda_account=(\d{13}\.[a-f0-9]{64}\.[a-f0-9]{64})(?:;|$)/)?.[1]
  if (!pass) return
  const expires = Number(pass.slice(0, 13)),
    key = pass.slice(14, 78)
  if (expires <= Date.now()) return
  if (timingSafeEqual(Buffer.from(accountPass(secret, sid, key, expires)), Buffer.from(pass))) return key
}

export function guestExpiry(secret: string, sid: string, cookies: string) {
  if (!secret || !sid) return
  const pass = cookies.match(/(?:^|;\s*)ronda_guest=(\d{13}\.[a-f0-9]{64})(?:;|$)/)?.[1]
  if (!pass) return
  const expires = Number(pass.slice(0, 13))
  if (expires <= Date.now()) return
  const expected = guestPass(secret, sid, expires)
  if (expected.length === pass.length && timingSafeEqual(Buffer.from(expected), Buffer.from(pass)))
    return expires
}
