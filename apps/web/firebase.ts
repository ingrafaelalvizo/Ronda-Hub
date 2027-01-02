import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  indexedDBLocalPersistence,
  initializeAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth'

// Loaded only when somebody signs in or already has an account, so guests never download it. Passwords go
// from this page straight to Firebase. Our own server only ever sees the short-lived ID token.
async function prepare() {
  const response = await fetch('/api/firebase/config')
  if (!response.ok) throw Error('Accounts are not available right now.')
  const { apiKey, test, localhost } = await response.json()
  const app = initializeApp({
    apiKey,
    authDomain: 'ronda-hub.firebaseapp.com',
    projectId: 'ronda-hub',
    appId: '1:541713662066:web:a4312eccf966d0197542eb',
  })
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  })
  if (test && location.hostname === '127.0.0.1' && new URL(test).hostname === '127.0.0.1')
    connectAuthEmulator(auth, test, { disableWarnings: true })
  await auth.authStateReady()
  return { auth, localhost: localhost === true }
}
let pending: ReturnType<typeof prepare> | undefined
const ready = () =>
  (pending ??= prepare().catch((err) => {
    pending = undefined
    throw err
  }))
const verify = (auth: Auth) =>
  sendEmailVerification(auth.currentUser!).then(
    () => true,
    () => false,
  )

export async function createAccount(email: string, password: string) {
  const { auth } = await ready()
  await createUserWithEmailAndPassword(auth, email, password)
  void verify(auth)
}
export async function signIn(email: string, password: string) {
  await signInWithEmailAndPassword((await ready()).auth, email, password)
}
export async function google() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await signInWithPopup((await ready()).auth, provider)
}
export async function resetPassword(email: string) {
  await sendPasswordResetEmail((await ready()).auth, email)
}
export async function verifyEmail() {
  const { auth } = await ready()
  return !!auth.currentUser && verify(auth)
}
// undefined: nobody is signed in to Firebase in this browser.
export async function idToken(fresh: boolean) {
  return (await ready()).auth.currentUser?.getIdToken(fresh)
}
export async function leave() {
  await signOut((await ready()).auth)
}
// http://127.0.0.1 is not on Google's list, but the same server usually answers on localhost as well.
export async function localhostAddress() {
  return location.hostname === '127.0.0.1' && (await ready()).localhost
    ? 'http://localhost' + (location.port && ':' + location.port)
    : undefined
}
