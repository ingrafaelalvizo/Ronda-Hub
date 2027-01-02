// The signed copies of the party and the room this player is in. Only our servers can read or change them.
// They outlive a reload, but not the tab.
const key = 'ronda-together'
let copies: Record<string, string> | undefined
export function kept() {
  if (copies) return copies
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? '{}')
    copies = v && typeof v === 'object' ? (v as Record<string, string>) : {}
  } catch {
    copies = {}
  }
  return copies
}
function store() {
  try {
    sessionStorage.setItem(key, JSON.stringify(copies))
  } catch {
    /* Without storage they last until the page closes. */
  }
}
export function keep(id: string, ticket: string) {
  kept()[id] = ticket
  store()
}
// Forget a party after leaving it.
export function keepOnly(ids: (string | undefined)[]) {
  const all = kept(),
    old = Object.keys(all).filter((id) => !ids.includes(id))
  if (!old.length) return
  for (const id of old) delete all[id]
  store()
}
