import { CloudError, CloudProfiles, type Identity, type ProfileBackend } from './cloud'
import { collection, ownerDocuments } from './firestore'
import { check, digest, Rejection } from './store'

const project = 'ronda-hub'
type Claims = { uid: string; exp: number; email?: string; email_verified?: boolean }
// Signature, audience, issuer and expiry were checked before this.
export function identify(claims: Claims, testers: Set<string>): Identity {
  const verified = claims.email_verified === true
  if (testers.size) {
    check(testers.has(claims.email?.toLowerCase() || ''), 'This account is outside the test group.')
    check(verified, 'Confirm your email first. Open the link we sent you, then sign in again.')
  }
  return { uid: claims.uid, expires: claims.exp * 1000, verified: verified || !claims.email }
}
// A fake Firebase on this computer, for the automated tests only.
function testAddress(hosted: boolean) {
  const value = process.env.RONDA_FIREBASE_TEST_URL
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST
  if (!value) {
    // With an emulator configured, the Admin SDK accepts unsigned tokens.
    if (emulator) throw Error('Remove the Firebase emulator variables before enabling cloud profiles.')
    return
  }
  const url = new URL(value)
  const publicSite = hosted || process.env.VERCEL || process.env.APP_ORIGIN?.startsWith('https:')
  if (publicSite || url.protocol !== 'http:' || url.hostname !== '127.0.0.1')
    throw Error('RONDA_FIREBASE_TEST_URL only works for tests on this computer.')
  process.env.FIREBASE_AUTH_EMULATOR_HOST = url.host
  return url.origin
}

export async function firebaseProfiles({ hosted = false } = {}) {
  if (process.env.RONDA_FIREBASE_ENABLED !== '1') return
  const apiKey = process.env.RONDA_FIREBASE_API_KEY
  if (!apiKey) {
    console.warn('Accounts are off: RONDA_FIREBASE_API_KEY is missing.')
    return
  }
  const test = testAddress(hosted)
  const testers = new Set(
    (process.env.RONDA_TEST_EMAILS || '')
      .toLowerCase()
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  const { initializeApp, getApps, applicationDefault, cert } = await import('firebase-admin/app')
  const { getAuth } = await import('firebase-admin/auth')
  const secret = process.env.RONDA_FIREBASE_ADMIN_JSON
  const account = secret ? JSON.parse(secret) : undefined
  if (secret && account?.project_id !== project) throw Error('Expected credentials for ' + project + '.')
  const admin = !test && !!(account || process.env.GOOGLE_APPLICATION_CREDENTIALS)
  // Checking a signature only needs the project id and Google's public certificates.
  const app =
    getApps()[0] ??
    initializeApp({
      projectId: project,
      ...(admin ? { credential: account ? cert(account) : applicationDefault() } : {}),
    })
  const verify: ProfileBackend['verify'] = async (token) => {
    let claims
    try {
      // With Admin credentials this also refuses disabled accounts and revoked sign-ins.
      claims = await getAuth(app).verifyIdToken(token, admin)
    } catch {
      throw new Rejection('Your sign-in expired. Please sign in again.')
    }
    return identify(claims, testers)
  }
  return new CloudProfiles({
    apiKey,
    test,
    ownerMode: !admin,
    verify,
    ...(admin ? await adminDocuments(app) : ownerDocuments(project, test)),
  })
}

async function adminDocuments(
  app: import('firebase-admin/app').App,
): Promise<Pick<ProfileBackend, 'read' | 'write'>> {
  const { getFirestore } = await import('firebase-admin/firestore')
  const db = getFirestore(app)
  const wrap = async <T>(run: () => Promise<T>) => {
    try {
      return await run()
    } catch (err) {
      const code = (err as { code?: number }).code
      // gRPC: not found, already exists, permission denied, failed precondition, unauthenticated
      throw new CloudError(
        code === 5 || code === 6 || code === 9
          ? 'conflict'
          : code === 7 || code === 16
            ? 'denied'
            : 'offline',
      )
    }
  }
  return {
    read: (uid) =>
      wrap(async () => {
        const doc = await db.collection(collection).doc(uid).get()
        if (doc.exists) return { data: doc.data(), stamp: doc.updateTime }
        // Version 1 kept one document per hashed id in another collection. It stays there as a backup.
        const old = await db.collection('rondaProfiles').doc(digest(uid)).get()
        return old.exists ? { data: old.data(), stamp: undefined } : undefined
      }),
    write: (uid, doc, stamp) =>
      wrap(async () => {
        const ref = db.collection(collection).doc(uid)
        const done = stamp
          ? await ref.update({ ...doc }, { lastUpdateTime: stamp as FirebaseFirestore.Timestamp })
          : await ref.create(doc)
        return done.writeTime
      }),
  }
}
