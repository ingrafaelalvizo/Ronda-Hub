// Works out what is left to do from the state alone. Players see it as the next hint, the tests follow it.
import {
  boltName,
  engineOf,
  engineSlots,
  hookGap,
  kinds,
  leadIds,
  leads,
  pallet,
  slotNames,
  slots,
  sockets,
  wireColors,
  sealed,
  type Kind,
  type Verb,
} from './data'
import {
  boltLevel,
  boltsOf,
  camGood,
  exists,
  filled,
  hosesShut,
  inEngineBay,
  leadsOn,
  mounted,
  partAt,
  sumpOpen,
  type Crew,
  type State,
} from './rules'

export type Task = {
  v: Verb | ''
  do:
    | 'out'
    | 'tight'
    | 'grab'
    | 'place'
    | 'pull'
    | 'plug'
    | 'hit'
    | 'hood'
    | 'lift'
    | 'winch'
    | 'rail'
    | 'cam'
    | 'pour'
    | 'key'
    | 'clear'
    | 'wait'
    | 'find'
  id: string
  to?: number
  at?: string // socket or slot
  text: string
}
const above: Record<string, string[]> = {} // slot -> the slots it covers
for (const k of slotNames) for (const o of slots[k].over) (above[o] ??= []).push(k)
const where: Record<string, string> = {
  FL: 'front left',
  FR: 'front right',
  RL: 'rear left',
  RR: 'rear right',
}
export function label(key: string) {
  const d = slots[key],
    corner = where[key.slice(-2)]
  const one = d.accepts ? kinds[d.accepts].name.toLowerCase() : boltName[d.cls].toLowerCase()
  if (corner) return `${corner} ${one}`
  const n = /(plug|p)(\d)$/.exec(key)?.[2]
  return n ? `${one} ${n}` : one
}
export const wireTo = (s: State, l: string) => {
  const f = s.parts.b ? 'b' : 'a',
    h = leads[l].home
  if (l[0] === 'w') return `${f}.w${s.fire[Number(l[1]) - 1] + 1}`
  return h[0] === '.' ? f + h : h
}
export const loosePart = (s: State, k: Kind) => {
  const free = Object.keys(s.parts).filter((id) => s.parts[id].k === k && !s.parts[id].at && !s.parts[id].bad)
  // Originals and the build kit come before new stock.
  return free.sort((a, b) => (s.parts[a].fresh ?? 0) - (s.parts[b].fresh ?? 0) || a.localeCompare(b))[0]
}
const wrench = (s: State, bolt: string, name: string) =>
  boltLevel(s, bolt) === 'over' ? `Too tight. Ease off the ${name}` : `Tighten the ${name}`
export function plan(s: State, all = false): Task[] {
  const f = s.parts.b ? 'b' : 'a',
    e = mounted(s)
  const bad = (key: string) => {
    const p = s.parts[partAt(s, key)]
    return !!p?.bad && (all || !!p.seen)
  }
  const drain = s.old && f === 'a'
  const known = new Map<string, boolean>()
  const relevant = (key: string) =>
    exists(s, key) && !sealed(key) && (!slots[key].engine || engineOf(key) === f)
  const firm = (key: string) => boltsOf(key).every((b) => ['ok', 'broken'].includes(boltLevel(s, b)))
  const complete = (key: string): boolean => {
    if (!known.has(key))
      known.set(
        key,
        filled(s, key) && !bad(key) && firm(key) && !off(key) && !(drain && slots[key].cls === 'sump'),
      )
    return known.get(key)!
  }
  const off = (key: string): boolean =>
    bad(key) || (above[key] ?? []).some((t) => relevant(t) && !complete(t))
  const out: Task[] = []
  const add = (zone: string, v: Task['v'], d: Task['do'], id: string, text: string, o: Partial<Task> = {}) =>
    out.push({ v, do: d, id, text, ...o, ...({ zone } as object) })
  const swap = f === 'b' && s.parts.a?.at === 'engine'
  // Newcomers get told where faults hide: under the hood first, then up close.
  const lost = all ? [] : Object.values(s.parts).filter((p) => p.bad && !p.seen && slots[p.at])
  if (lost.length)
    add(
      lost.every((p) => slots[p.at].zone === 'bay') ? 'bay' : 'any',
      'xray',
      'find',
      '',
      s.hood < 0.6
        ? 'Look closely at the car for worn parts'
        : 'Look closely at parts. F shows hidden faults',
    )

  // Take the old engine out.
  if (swap) {
    if (s.leads.black.at && s.load !== 'a')
      add('bay', 'wire', 'pull', 'black', 'Take the black battery clamp off')
    const tied = leadsOn(s, 'engine')
    for (const l of tied) add('bay', 'wire', 'pull', l, `Pull off the ${leads[l].name.toLowerCase()}`)
    const on = boltsOf('engine').filter((b) => s.bolts[b] > 0.02 && s.bolts[b] !== 9)
    for (const b of on) add('bay', 'turn', 'out', b, 'Unscrew the engine mounts')
    if (!tied.length && !on.length) {
      if (s.load !== 'a')
        add('bay', 'wire', 'plug', 'hook', 'Hook the hoist to the old engine', { at: 'a.eye' })
      else
        add('bay', 'machine', 'winch', 'winch', 'Crank the old engine out', { to: 1.36 + s.lift + hookGap })
    }
  } else if (s.load === 'a') {
    const p = s.parts.a
    if (p.at) add('any', 'wire', 'pull', 'hook', 'Unhook the old engine')
    else if (Math.abs(s.u - pallet.x) > 0.3) {
      if (Math.abs(s.u) < 1.3 && p.y < 1.29 + s.lift)
        add('any', 'machine', 'winch', 'winch', 'Crank it higher', { to: 1.36 + s.lift + hookGap })
      else add('any', 'heavy', 'rail', 'rail', 'Push the old engine over the pallet', { to: pallet.x })
    } else add('any', 'machine', 'winch', 'winch', 'Lower it onto the pallet', { to: pallet.y + hookGap })
  }
  // Every slot: off, on or tight.
  for (const key of slotNames) {
    if (!relevant(key) || key === 'engine') continue
    const d = slots[key],
      onStand = d.engine && s.parts[f].at !== 'engine',
      zone = onStand ? 'any' : d.zone === 'any' ? 'bay' : d.zone,
      verb: Verb = d.hand ? 'light' : 'turn'
    if (onStand && s.load === f) continue
    if (d.cls === 'sump' && drain && !onStand) {
      if (!sumpOpen(s, f)) add('under', 'turn', 'out', key + ':0', 'Open the drain plug')
      else add('under', '', 'wait', '', 'Let the old oil run out')
      continue
    }
    if (off(key) && filled(s, key)) {
      if (d.over.some((o) => filled(s, o))) continue
      const tied = leadsOn(s, key)
      for (const l of tied) add(zone, 'wire', 'pull', l, `Pull off the ${leads[l].name.toLowerCase()}`)
      if (tied.length) continue
      const on = boltsOf(key).filter((b) => s.bolts[b] > 0.02 && s.bolts[b] !== 9)
      for (const b of on) add(zone, verb, 'out', b, `Unscrew the ${label(key)}`)
      if (on.length) continue
      const id = partAt(s, key)
      if (s.parts[id].rust) add(zone, 'turn', 'hit', id, `Hammer the ${label(key)} loose`)
      else add(zone, kinds[d.accepts!].verb, 'grab', id, `Take off the ${label(key)}`, { at: key })
    } else if (!off(key) && !filled(s, key)) {
      if (d.needs.some((n) => !filled(s, n))) continue
      if (d.accepts === 'tbelt' && !camGood(s, f)) {
        add(zone, 'turn', 'cam', 'cam' + f, 'Line up the timing mark', { to: s.camTo })
        continue
      }
      const id = loosePart(s, d.accepts!)
      if (id) add(zone, kinds[d.accepts!].verb, 'place', id, `Fit the ${label(key)}`, { at: key })
    } else if (filled(s, key) && !bad(key) && !firm(key)) {
      const tied = d.cls === 'plug' ? leadsOn(s, key) : []
      for (const l of tied) add(zone, 'wire', 'pull', l, `Pull off the ${leads[l].name.toLowerCase()}`)
      if (tied.length) continue
      for (const b of boltsOf(key))
        if (!['ok', 'broken'].includes(boltLevel(s, b)))
          add(zone, verb, 'tight', b, wrench(s, b, label(key)), {
            to: d.hand ? 1.05 : 1 + s.spec[d.cls] / 120,
          })
    }
  }
  // Bring the new engine over.
  const built = f === 'b' && Object.keys(engineSlots).every((k) => complete('b.' + k))
  if (f === 'b' && !swap && s.load !== 'a') {
    const p = s.parts.b
    if (p.at === 'stand' && built)
      if (s.load !== 'b')
        add('any', 'wire', 'plug', 'hook', 'Hook the hoist to the new engine', { at: 'b.eye' })
      else add('any', 'machine', 'winch', 'winch', 'Crank the new engine up', { to: 1.36 + s.lift + hookGap })
    else if (!p.at) {
      if (Math.abs(s.u) > 0.04) {
        if (p.y < 1.29 + s.lift)
          add('any', 'machine', 'winch', 'winch', 'Crank it higher', { to: 1.36 + s.lift + hookGap })
        else add('any', 'heavy', 'rail', 'rail', 'Push the new engine over the car', { to: 0 })
      } else add('bay', 'machine', 'winch', 'winch', 'Lower it into the car', { to: hookGap + 0.55 + s.lift })
    } else if (p.at === 'engine' && s.load === 'b')
      add('bay', 'wire', 'pull', 'hook', 'Unhook the new engine')
  }
  const seated = e === f,
    solid = seated && firm('engine')
  if (seated && !solid && !s.load)
    for (const b of boltsOf('engine'))
      if (!['ok', 'broken'].includes(boltLevel(s, b)))
        add('bay', 'turn', 'tight', b, wrench(s, b, 'engine mounts'), { to: 1 + s.spec.engine / 120 })
  // Wires and hoses.
  if (solid)
    for (const l of leadIds) {
      if (l === 'hook' || l === 'scanner') continue
      const goal = wireTo(s, l),
        on = sockets[goal].on,
        now = s.leads[l].at
      if (now === goal) continue
      if (now) add('bay', 'wire', 'pull', l, `The ${leads[l].name.toLowerCase()} is in the wrong place`)
      else if ((!slots[on] || complete(on)) && !Object.values(s.leads).some((q) => q.at === goal))
        add(
          'bay',
          'wire',
          'plug',
          l,
          l[0] === 'w'
            ? `Plug the ${wireColors[Number(l[1]) - 1].toLowerCase()} wire on`
            : `Connect the ${leads[l].name.toLowerCase()}`,
          { at: goal },
        )
    }
  // Fluids.
  if (solid && !drain && complete(f + '.sump') && complete(f + '.filter') && s.oil[f] < 0.86)
    add('bay', 'fluid', 'pour', 'oil', 'Pour in new oil', { to: 0.95 })
  if (hosesShut(s) && !bad('radiator') && s.cool < 0.86)
    add('bay', 'fluid', 'pour', 'cool', 'Fill up the coolant', { to: 0.95 })

  // Sort by what the lift allows right now.
  const fits = (z: string) =>
    z === 'bay'
      ? s.lift <= 0.4
      : z === 'side'
        ? s.lift >= 0.1 && s.lift <= 1.1
        : z === 'under'
          ? s.lift >= 1.5
          : true
  const zoned = out as (Task & { zone: string })[],
    now = zoned.filter((t) => fits(t.zone))
  if (s.hood < 0.95 && now.some((t) => t.zone === 'bay'))
    now.unshift({ v: '', do: 'hood', id: 'hood', to: 1, text: 'Open the hood', zone: 'bay' })
  if (now.some((t) => t.do !== 'find')) return now
  if (zoned.some((t) => t.do !== 'find')) {
    const z = zoned.find((t) => t.do !== 'find')!.zone,
      to = z === 'under' ? 1.56 : z === 'side' ? 0.25 : 0
    return [
      ...now,
      {
        v: 'machine',
        do: 'lift',
        id: to > s.lift ? 'lift' : 'drop',
        to,
        text: to > s.lift ? 'Pump the car up' : 'Lower the car',
      },
    ]
  }
  if (now.length) return now
  for (const [id, p] of Object.entries(s.parts))
    if (inEngineBay(s, p))
      return [
        {
          v: kinds[p.k].verb,
          do: 'clear',
          id,
          text: `Take the ${kinds[p.k].name.toLowerCase()} out of the engine bay`,
        },
      ]
  if (s.lift > 0.02) return [{ v: 'machine', do: 'lift', id: 'drop', to: 0, text: 'Lower the car' }]
  if (s.hood > 0.03) return [{ v: '', do: 'hood', id: 'hood', to: 0, text: 'Close the hood' }]
  return [{ v: '', do: 'key', id: 'key', to: 1, text: 'Turn the key at the driver window' }]
}
// The hint for one person: first what is in their hands, then the first task they may do.
export function hint(s: State, me: Crew, tasks: Task[]): Task | undefined {
  const p = s.parts[me.held]
  if (p?.bad)
    return {
      v: '',
      do: 'clear',
      id: me.held,
      text: `Throw the old ${kinds[p.k].name.toLowerCase()} in the bin`,
    }
  if (p && !kinds[p.k].tool) {
    const t = tasks.find((t) => t.do === 'place' && s.parts[t.id]?.k === p.k)
    return t ?? { v: '', do: 'clear', id: me.held, text: `Put the ${kinds[p.k].name.toLowerCase()} down` }
  }
  if (me.lead)
    return (
      tasks.find((t) => t.do === 'plug' && t.id === me.lead) ?? {
        v: '',
        do: 'find',
        id: me.lead,
        text: `Let go of the ${leads[me.lead].name.toLowerCase()}`,
      }
    )
  return tasks.find((t) => !t.v || me.verbs.includes(t.v)) ?? undefined
}
