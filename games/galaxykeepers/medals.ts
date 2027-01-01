// Achievements. Each one reads real expedition state; the best result of every player stays in their browser.
import { places, rules } from './data'
import { inShip, isInside } from './ground'
import type { View } from './sim'
import { Lock } from './walk'

type Me = View['crew'][number]
export type Medal = {
  id: string
  title: string
  note: string
  goal: number
  value: (v: View, me: Me, seen: string[]) => number
}
const danger = places.filter((p) => p.kind === 'danger')
const feat = (v: View) => v.me!.feats
export const medals: Medal[] = [
  {
    id: 'haul',
    title: 'First payday',
    note: 'Bring loot back to the ship',
    goal: 1,
    value: (v) => Math.min(1, v.me!.hauled),
  },
  {
    id: 'hoard',
    title: 'Hoarder',
    note: 'Haul 500 credits in one expedition',
    goal: 500,
    value: (v) => v.me!.hauled,
  },
  {
    id: 'mule',
    title: 'Company mule',
    note: 'Haul 1500 credits in one expedition',
    goal: 1500,
    value: (v) => v.me!.hauled,
  },
  {
    id: 'search',
    title: 'Scavenger',
    note: 'Find loot in 20 containers',
    goal: 20,
    value: (v) => v.me!.found,
  },
  {
    id: 'down3',
    title: 'Going down',
    note: 'Reach level 3 of a facility',
    goal: 3,
    value: (v) => feat(v).deepest,
  },
  {
    id: 'down5',
    title: 'The bottom',
    note: 'Reach level 5 of a facility',
    goal: 5,
    value: (v) => feat(v).deepest,
  },
  { id: 'locks', title: 'Locksmith', note: 'Force 5 locked doors', goal: 5, value: (v) => feat(v).doors },
  {
    id: 'warp',
    title: 'Scrambled',
    note: 'Let the teleporter drop you inside',
    goal: 1,
    value: (v) => feat(v).warps,
  },
  {
    id: 'recall',
    title: 'Lifeline',
    note: 'Teleport a crewmate back to the ship',
    goal: 1,
    value: (v) => feat(v).saves,
  },
  {
    id: 'medic',
    title: 'Nobody left behind',
    note: 'Revive 3 crewmates',
    goal: 3,
    value: (v) => v.me!.revives,
  },
  { id: 'kill', title: 'Pest control', note: 'Kill 10 creatures', goal: 10, value: (v) => v.me!.kills },
  {
    id: 'snipe',
    title: 'Long shot',
    note: 'Kill something 25 m away with the rifle',
    goal: 1,
    value: (v) => feat(v).snipes,
  },
  {
    id: 'elite',
    title: 'Bigger than you',
    note: 'Kill an elite creature',
    goal: 1,
    value: (v) => feat(v).elites,
  },
  {
    id: 'fear',
    title: 'Keep breathing',
    note: 'Reach maximum dread and stay on your feet',
    goal: 1,
    value: (v, me) => +(v.me!.dread > 0.94 && me.lock === Lock.free),
  },
  {
    id: 'night',
    title: 'Last one out',
    note: 'Be aboard when the ship leaves at night',
    goal: 1,
    value: (v, me) =>
      +(v.phase === 'launch' && v.day > rules.night && inShip(me, v.ship.frame) && me.lock < Lock.dead),
  },
  {
    id: 'dark',
    title: 'Lights out',
    note: 'Stand on level 3 or deeper during a power cut',
    goal: 1,
    value: (v, me) => +(!v.power && isInside(me.x) && me.y < -7 && me.lock < Lock.down),
  },
  {
    id: 'bounty',
    title: 'Bounty hunter',
    note: 'Bring a bounty home',
    goal: 1,
    value: (v) => +v.bounties.some((b) => b.done),
  },
  {
    id: 'quota',
    title: 'Paid in full',
    note: 'Pay a Guild quota',
    goal: 1,
    value: (v) => +(v.term > 0 || !!v.over?.win),
  },
  {
    id: 'win',
    title: 'Contract complete',
    note: 'Finish a whole contract',
    goal: 1,
    value: (v) => +!!v.over?.win,
  },
  {
    id: 'hard',
    title: 'Hazard pay',
    note: 'Finish a contract on Hardcore',
    goal: 1,
    value: (v) => +(!!v.over?.win && v.hard),
  },
  {
    id: 'atlas',
    title: 'Cartographer',
    note: 'Return alive from every dangerous world',
    goal: danger.length,
    value: (_, __, seen) => seen.length,
  },
  {
    id: 'null',
    title: 'Second report',
    note: 'Land on Eventide and leave alive',
    goal: 1,
    value: (v, me) =>
      +(v.at === 'null' && v.phase === 'launch' && inShip(me, v.ship.frame) && me.lock < Lock.dead),
  },
]
export type Record_ = { best: Record<string, number>; worlds: string[] }
const key = 'gk.medals'
export function load(): Record_ {
  try {
    const q = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Record_>,
      best: Record<string, number> = {}
    for (const m of medals) {
      const n = Number(q.best?.[m.id])
      if (Number.isFinite(n) && n > 0) best[m.id] = Math.min(m.goal, n)
    }
    return {
      best,
      worlds: danger.map((p) => p.id).filter((id) => Array.isArray(q.worlds) && q.worlds.includes(id)),
    }
  } catch {
    return { best: {}, worlds: [] }
  }
}
// Folds the current state into the record. Returns the medals that were just earned, or nothing when it is unchanged.
export function advance(r: Record_, v: View, id: string): { record: Record_; fresh: Medal[] } | undefined {
  const me = v.crew.find((c) => c.id === id)
  if (!me || !v.me) return
  const worlds = danger
      .map((p) => p.id)
      .filter((w) => r.worlds.includes(w) || v.me!.feats.worlds.includes(w)),
    best = { ...r.best },
    fresh: Medal[] = []
  let changed = worlds.length !== r.worlds.length
  for (const m of medals) {
    const now = Math.min(m.goal, Math.floor(m.value(v, me, worlds))),
      old = best[m.id] ?? 0
    if (now <= old) continue
    changed = true
    best[m.id] = now
    if (now >= m.goal) fresh.push(m)
  }
  return changed ? { record: { best, worlds }, fresh } : undefined
}
export const save = (r: Record_) => localStorage.setItem(key, JSON.stringify(r))
