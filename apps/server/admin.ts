import { localStore } from './local'
import { hashPassword, check } from './store'

const [cmd, arg] = process.argv.slice(2)
const store = localStore()
try {
  await store.init()
  if (cmd === 'reports') {
    const result = await store.db.query(`
      SELECT r.id,r.reported_at,a.handle AS sender,b.handle AS target,r.reason
      FROM reports r JOIN users a ON a.id=r.sender JOIN users b ON b.id=r.target
      WHERE NOT r.reviewed ORDER BY r.id LIMIT 100`)
    console.table(result.rows)
  } else if (cmd === 'reviewed') {
    check(/^[1-9]\d*$/.test(arg), 'Enter the report number.')
    const r = await store.db.query('UPDATE reports SET reviewed=true WHERE id=$1 RETURNING id', [arg])
    check(r.rows.length, 'Report not found.')
    console.log('Report reviewed.')
  } else if (cmd === 'reset') {
    const account = store.byHandle(arg || '')
    check(account?.registered, 'Use a registered account ID.')
    check(
      typeof process.env.RONDA_TEMP_PASSWORD === 'string',
      'Set RONDA_TEMP_PASSWORD in the local process.',
    )
    const value = await hashPassword(process.env.RONDA_TEMP_PASSWORD)
    await store.db.transaction(async (tx) => {
      await tx.query('UPDATE users SET password=$1 WHERE id=$2', [value, account.id])
      await tx.query('DELETE FROM sessions WHERE player=$1', [account.id])
    })
    console.log('Password updated. All sessions for this account were closed.')
  } else {
    console.log('admin.ts reports | reviewed <id> | reset <identificador>')
  }
} finally {
  await store.close()
}
