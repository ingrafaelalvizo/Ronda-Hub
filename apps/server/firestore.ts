import { CloudError, type CloudDoc, type CloudFault, type ProfileBackend, type Remote } from './cloud'

// The player's own document over the Firestore REST API, signed with that player's ID token. The security
// rules in infra/firestore.rules decide what each token may touch, so this needs no secret key.
export const collection = 'rondaPlayers'
type Value =
  | { integerValue: string }
  | { stringValue: string }
  | { mapValue: { fields?: Record<string, Value> } }
  | Record<string, unknown>

export function toFields(doc: object): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(doc).map(([key, v]): [string, Value] => [
      key,
      typeof v === 'number'
        ? { integerValue: String(v) }
        : typeof v === 'string'
          ? { stringValue: v }
          : { mapValue: { fields: toFields(v as object) } },
    ]),
  )
}
export function fromFields(fields: Record<string, any> = {}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, v]) => [
      key,
      v?.integerValue !== undefined
        ? Number(v.integerValue)
        : v?.mapValue
          ? fromFields(v.mapValue.fields)
          : (v?.stringValue ?? v?.doubleValue ?? v?.booleanValue ?? null),
    ]),
  )
}
function fault(status: number, reason: string): CloudFault {
  if (status === 401) return 'token'
  if (status === 403) return 'denied'
  if (status === 409 || reason === 'FAILED_PRECONDITION') return 'conflict'
  return 'offline'
}

export function ownerDocuments(
  project: string,
  base = 'https://firestore.googleapis.com',
): Pick<ProfileBackend, 'read' | 'write'> {
  async function call(uid: string, token: string, query = '', body?: object) {
    const url = `${base}/v1/projects/${project}/databases/(default)/documents/${collection}/${encodeURIComponent(uid)}${query}`
    let status: number, reply: any
    try {
      const res = await fetch(url, {
        method: body ? 'PATCH' : 'GET',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      })
      status = res.status
      reply = await res.json()
    } catch {
      // Never pass the original error on. It can describe the request.
      throw new CloudError('offline')
    }
    if (status === 200) return reply
    // A missing document is normal, a missing database is not.
    if (status === 404 && !body && !/database/i.test(String(reply?.error?.message).split('"')[0])) return
    if (status === 404 && body && query.includes('updateTime')) throw new CloudError('conflict')
    throw new CloudError(fault(status, String(reply?.error?.status)))
  }
  return {
    async read(uid, token): Promise<Remote | undefined> {
      const doc = await call(uid, token)
      return doc && { data: fromFields(doc.fields), stamp: doc.updateTime }
    },
    async write(uid, doc: CloudDoc, stamp, token) {
      const query = stamp
        ? '?currentDocument.updateTime=' + encodeURIComponent(String(stamp))
        : '?currentDocument.exists=false'
      try {
        return (await call(uid, token, query, { fields: toFields(doc) })).updateTime
      } catch (err) {
        // The rules also refuse an older revision, which looks just like rules that were never published.
        if (!(err instanceof CloudError) || err.kind !== 'denied') throw err
        const now = await call(uid, token)
        throw now && now.updateTime !== stamp ? new CloudError('conflict') : err
      }
    },
  }
}
