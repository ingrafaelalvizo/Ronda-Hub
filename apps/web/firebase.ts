import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  inMemoryPersistence,
  initializeAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import { session } from './network'

async function prepare() {
  const response = await fetch('/api/firebase/config')
  if (!response.ok) throw Error('Cloud sign-in is unavailable.')
  const { apiKey } = await response.json()
  const app = initializeApp({
    apiKey,
    authDomain: 'ronda-hub.firebaseapp.com',
    projectId: 'ronda-hub',
    appId: '1:541713662066:web:a4312eccf966d0197542eb',
  })
  return initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  })
}
let pending: ReturnType<typeof prepare> | undefined
export async function googleLogin() {
  const auth = await (pending ??= prepare().catch((err) => {
    pending = undefined
    throw err
  }))
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    const { user } = await signInWithPopup(auth, provider)
    await session('firebase', { idToken: await user.getIdToken() })
  } finally {
    // The game uses its own HttpOnly session. Don't persist Firebase tokens in the browser.
    await signOut(auth)
  }
}
