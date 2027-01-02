import type { SessionResponse, User } from '../../packages/contracts'

// Remembers only that this browser uses an account, with the last nickname in case the cloud is unreachable.
const flag = 'ronda-account'
type Remembered = { name: string; avatar: number }
export function remembered(): Remembered | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(flag) ?? 'null')
    return v && typeof v.name === 'string' && Number.isInteger(v.avatar) ? v : undefined
  } catch {
    return
  }
}
export function remember(me?: Pick<User, 'name' | 'avatar'>) {
  try {
    if (me) localStorage.setItem(flag, JSON.stringify({ name: me.name, avatar: me.avatar }))
    else localStorage.removeItem(flag)
  } catch {
    /* Without storage the player signs in again next time. */
  }
}
export async function session(path: string, body?: object): Promise<SessionResponse> {
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: JSON.stringify(body),
    // A request that got lost must not hold up the next attempt.
    signal: AbortSignal.timeout(10_000),
  })
  const reply: SessionResponse = await r.json()
  if (!r.ok || reply.error) throw Error(reply.error || 'Could not start a session.')
  return reply
}
// What the guest in this browser did before signing in. Survives the reload that opens the account.
export const waiting = 'ronda-carry'
type Carry = { from: string; server: boolean }
export function pendingCarry(): Carry | undefined {
  try {
    const v = JSON.parse(sessionStorage.getItem(waiting) ?? 'null')
    return v && typeof v.from === 'string' ? v : undefined
  } catch {
    return
  }
}
const firebase = () => import('./firebase')

// Trade the Firebase sign-in for this site's own session.
export async function exchange(fresh = true) {
  const idToken = await (await firebase()).idToken(fresh)
  if (!idToken) return
  const reply = await session('firebase', { idToken, ...remembered() })
  if (reply.me) remember(reply.me)
  return reply
}
// On page load, after a server restart, or when another server instance answers. One attempt at a time.
let resuming: Promise<User | null | undefined> | undefined
export function resume() {
  return (resuming ??= exchange()
    .then((reply) => {
      if (!reply) remember(undefined)
      return reply?.me
    })
    .finally(() => (resuming = undefined)))
}
export const freshToken = async () => (await firebase()).idToken(true)

export async function signOutEverywhere(cloud: boolean) {
  await session('logout', {})
  if (!cloud && !remembered()) return
  remember(undefined)
  await (await firebase()).leave()
}

const messages: Record<string, string> = {
  'auth/email-already-in-use': 'That email already has an account. Choose Sign in instead.',
  'auth/invalid-email': 'Check the email address.',
  'auth/missing-email': 'Enter your email address first.',
  'auth/weak-password': 'Choose a longer password. Use at least 8 characters.',
  'auth/password-does-not-meet-requirements': 'Choose a stronger password with letters and numbers.',
  'auth/invalid-credential': 'The email or password is not right. Try again, or reset your password.',
  'auth/invalid-login-credentials': 'The email or password is not right. Try again, or reset your password.',
  'auth/wrong-password': 'The email or password is not right. Try again, or reset your password.',
  'auth/user-not-found': 'The email or password is not right. Try again, or create an account.',
  'auth/user-disabled': 'This account was turned off.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, or reset your password.',
  'auth/network-request-failed': 'Could not connect. Check your internet and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups here and try again.',
  'auth/popup-closed-by-user': 'The Google window was closed before you finished.',
  'auth/cancelled-popup-request': 'The Google window was closed before you finished.',
  'auth/unauthorized-domain': 'Google sign-in is not set up for this address yet. Use your email instead.',
  'auth/operation-not-allowed': 'This way to sign in is turned off. Try another one.',
  'auth/account-exists-with-different-credential':
    'That email already has an account. Sign in with its password.',
}
export const codeOf = (error: unknown) => String((error as { code?: string })?.code ?? '')
export function explain(error: unknown) {
  const code = codeOf(error)
  if (messages[code]) return messages[code]
  return code ? 'Something went wrong. Try again in a moment.' : (error as Error).message
}
