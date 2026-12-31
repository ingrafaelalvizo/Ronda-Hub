import { createHmac, timingSafeEqual } from 'node:crypto'

// A second worker can admit a guest whose login ran elsewhere. Never authorizes an account.
export function guestPass(secret: string, sid: string, expires: number) {
  const mac = createHmac('sha256', secret)
    .update('guest:' + sid + ':' + expires)
    .digest('hex')
  return expires + '.' + mac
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
