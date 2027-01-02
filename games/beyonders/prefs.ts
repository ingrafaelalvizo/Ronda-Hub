// Settings for this game only. They live in the browser and never travel to the server.
export const actions = {
  aid: ['Use, help a friend, board', 'KeyE'],
  vent: ['Cool your gun', 'KeyR'],
  power1: ['First power', 'KeyQ'],
  power2: ['Second power', 'KeyG'],
  draw: ['Draw or holster', 'KeyX'],
  drop: ['Put your weapon down', 'KeyB'],
  helmet: ['Helmet on or off', 'KeyN'],
  sit: ['Sit down', 'KeyZ'],
  view: ['First or third person', 'KeyV'],
  beam: ['Beam up to your ship', 'KeyH'],
  map: ['Map', 'KeyM'],
  jobs: ['Missions', 'KeyJ'],
  crew: ['Crew', 'KeyP'],
  kit: ['Inventory and character', 'KeyI'],
  look: ['Change your look', 'KeyU'],
  help: ['Help', 'F1'],
} as const
export type ActionId = keyof typeof actions
// Movement and flight keys stay fixed: they double as analog axes and gamepad buttons.
export const fixed = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyC', 'KeyF', 'Escape', 'Tab']
const ranges = {
  master: [1, 0, 1],
  music: [0.8, 0, 1],
  effects: [1, 0, 1],
  sense: [1, 0.2, 3],
  aimSense: [0.8, 0.2, 2],
  fov: [70, 60, 100],
  shake: [1, 0, 1],
  hud: [1, 0.8, 1.25],
  hudFade: [0.6, 0.35, 1],
} as const
const flags = {
  invertY: false,
  aimToggle: false,
  crouchToggle: false,
  startFirst: false,
  hints: true,
  bloom: true,
  mood: true, // colour grading that follows the place you are in
} as const
const sights = ['dot', 'cross', 'circle'] as const
export type Prefs = { -readonly [K in keyof typeof ranges]: number } & {
  -readonly [K in keyof typeof flags]: boolean
} & { sight: (typeof sights)[number]; keys: Record<ActionId, string> }
export const limits = ranges
const store = 'ronda-beyonders-prefs'
const ids = Object.keys(actions) as ActionId[]
export function cleanPrefs(raw: unknown): Prefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>,
    p = { sight: sights.find((s) => s === o.sight) ?? 'dot', keys: {} } as unknown as Record<string, unknown>
  for (const [k, [d, lo, hi]] of Object.entries(ranges)) {
    const v = o[k]
    p[k] = typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d
  }
  for (const [k, d] of Object.entries(flags)) p[k] = typeof o[k] === 'boolean' ? o[k] : d
  // Two actions on one key would make both useless, so the later one goes back to a free default.
  const want = (o.keys && typeof o.keys === 'object' ? o.keys : {}) as Record<string, unknown>,
    keys = p.keys as Record<string, string>,
    valid = (k: unknown): k is string =>
      typeof k === 'string' && /^(Key[A-Z]|Digit[6-9]|F[1-4]|Mouse[34])$/.test(k) && !fixed.includes(k)
  for (const id of ids) {
    const k = want[id]
    if (valid(k) && !Object.values(keys).includes(k)) keys[id] = k
  }
  for (const id of ids)
    if (!keys[id])
      keys[id] = [actions[id][1], ...ids.map((n) => actions[n][1])].find(
        (k) => !Object.values(keys).includes(k),
      )!
  return p as Prefs
}
function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(store) ?? '{}')
    raw.sense ??= Number(localStorage.getItem('ronda-beyonders-sense')) || undefined
    return cleanPrefs(raw)
  } catch {
    return cleanPrefs({})
  }
}
let current: Prefs | undefined
const subs = new Set<() => void>()
export const prefs = (): Prefs => (current ??= read())
export function setPrefs(change: Partial<Prefs>) {
  current = cleanPrefs({ ...prefs(), ...change })
  try {
    localStorage.setItem(store, JSON.stringify(current))
  } catch {
    // Private windows can refuse storage. The settings still apply until the page closes.
  }
  for (const f of subs) f()
}
export const resetPrefs = () => setPrefs({ ...cleanPrefs({}) })
export const onPrefs = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}
// The action behind a pressed key.
export const actionOf = (k: string) => {
  const { keys } = prefs()
  return ids.find((id) => keys[id] === k)
}
export const keyOf = (id: ActionId) => prefs().keys[id]
// 'KeyE' reads as E, 'Mouse3' as Mouse 4.
export const keyName = (k: string) =>
  k.startsWith('Key')
    ? k.slice(3)
    : k.startsWith('Digit')
      ? k.slice(5)
      : k.startsWith('Mouse')
        ? 'Mouse ' + (+k.slice(5) + 1)
        : k
