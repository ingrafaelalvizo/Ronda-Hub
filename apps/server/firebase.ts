import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { CloudProfiles } from './cloud'
import { check } from './store'

export async function firebaseProfiles() {
  if (process.env.RONDA_FIREBASE_ENABLED !== '1') return
  const file = '.env.firebase.local'
  const apiKey =
    process.env.RONDA_FIREBASE_API_KEY ||
    (existsSync(file) ? parseEnv(readFileSync(file, 'utf8')).RONDA_FIREBASE_API_KEY : undefined)
  if (!apiKey) throw Error('Set RONDA_FIREBASE_API_KEY before enabling cloud profiles.')
  const testers = new Set(
    (process.env.RONDA_TEST_EMAILS || '')
      .toLowerCase()
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  const { initializeApp, applicationDefault, cert } = await import('firebase-admin/app')
  const { getAuth } = await import('firebase-admin/auth')
  const { getFirestore } = await import('firebase-admin/firestore')
  const secret = process.env.RONDA_FIREBASE_ADMIN_JSON
  const account = secret ? JSON.parse(secret) : undefined
  if (secret && account?.project_id !== 'ronda-hub') throw Error('Expected credentials for ronda-hub.')
  const app = initializeApp({
    projectId: 'ronda-hub',
    credential: account ? cert(account) : applicationDefault(),
  })
  const documents = getFirestore(app).collection('rondaProfiles')
  return new CloudProfiles({
    apiKey,
    async verify(token) {
      const claims = await getAuth(app).verifyIdToken(token)
      check(
        claims.firebase.sign_in_provider === 'google.com' &&
          claims.email_verified &&
          claims.auth_time >= Date.now() / 1000 - 300,
        'Please sign in with Google again.',
      )
      check(
        !testers.size || testers.has(claims.email?.toLowerCase() || ''),
        'This account is outside the test group.',
      )
      return claims.uid
    },
    async read(key) {
      return (await documents.doc(key).get()).data()
    },
    async write(key, data) {
      await documents.doc(key).set(data)
    },
  })
}
