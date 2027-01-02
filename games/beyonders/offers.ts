// What the E key would do right now. The server has the last word; this only decides what to show.
import {
  beasts,
  dockRange,
  guns,
  hulls,
  isForce,
  orbitGate,
  orbitRange,
  planets,
  stations,
  vehicles,
  type Spot,
  type StationId,
} from './data'
import { decks } from './decks'
import { crewSize } from './crews'
import type { Crowd } from './crowd'
import type { Feet } from './feet'
import type { Fleet } from './fleet'
import type { Link, Prompt } from './link'
import { sector, stationOf } from './sector'
import { needs } from './needs'
import { F, S, type View } from './wire'

const ask = (key: string, text: string, need: number): Prompt => ({ key, text, need })
function ready(o: Spot, v: View, link: Link): string | undefined {
  const pr = link.profile!,
    me = v.me,
    f = pr.faction,
    ship = me.place.startsWith('ship:') ? v.s.find((s) => s.i === me.ship) : undefined,
    mine = !!ship?.o
  if (
    ship &&
    !mine &&
    ['pilot', 'gunner', 'engine', 'wardrobe', 'map', 'brig', 'bunk', 'medbay', 'hold'].includes(o.kind)
  )
    return
  const t = o.id.includes(':')
      ? v.towns.find((t) => t.id === o.id.split(':').slice(1, 3).join(':'))
      : undefined,
    leads = v.a.some((a) => a.f & F.captive)
  switch (o.kind) {
    case 'speeder':
    case 'patient':
    case 'crew':
      return
    case 'pilot':
      return 'Take the controls'
    case 'gunner':
      return o.label
    case 'engine':
      return ship && ship.h < 0.995 ? 'Hold to repair the engine' : undefined
    case 'exit':
      return me.place.startsWith('station:')
        ? v.bays.some((b) => b.o === me.id)
          ? 'Board your ship'
          : 'Call your ship to this hangar'
        : ship && ship.f & S.docked
          ? 'Walk down the ramp'
          : ship?.i === me.own
            ? undefined
            : 'Beam back to your ship'
    case 'crate':
      if (!ship || mine) return
      if (v.check?.seen[o.n ?? 0]) return
      return f === 'republic' && !(ship.f & S.disabled) ? 'Open and inspect the crate' : 'Take the cargo'
    case 'captain':
      return f === 'republic' && ship && ship.f & S.held && !(ship.f & S.inspected)
        ? 'Ask for papers'
        : undefined
    case 'secret':
      return ship ? (!mine ? 'Check behind the panel' : undefined) : o.label
    case 'brig':
      return me.captives || leads ? 'Lock up your prisoner' : undefined
    case 'beacon':
      return t && f !== 'hunter' && t.side !== f ? 'Hold to claim the beacon' : undefined
    case 'vault':
      return t && f === 'hunter' ? 'Crack the vault' : undefined
    case 'relay':
      return f === 'separatist'
        ? t && t.side !== 'separatist'
          ? 'Sabotage the generator'
          : undefined
        : f === 'republic'
          ? 'Repair the generator'
          : undefined
    case 'cage':
      return t && t.cages > 0 && f !== 'separatist'
        ? 'Free the hostages'
        : me.captives || leads
          ? 'Lock up your prisoner'
          : undefined
    case 'relic':
      return pr.relics.includes(o.id) ? undefined : 'Take the relic'
    default:
      return o.label
  }
}
export function offers(
  v: View,
  feet: Feet | undefined,
  spots: Spot[],
  crowd: Crowd,
  fleet: Fleet,
  link: Link,
): Prompt | undefined {
  const me = v.me
  if (!link.profile || link.panel || me.beam || me.down > 0 || me.dead !== undefined || me.rest) return
  const hold = me.hold
  if (me.seat && me.place.startsWith('ship:')) {
    if (me.jump) return
    const c = fleet.crafts.get(me.ship ?? '')
    if (!c) return
    const far = (x: number, y: number, z: number) => Math.hypot(x - c.pos.x, y - c.pos.y, z - c.pos.z),
      on = (p: Prompt) => ({ ...p, on: hold?.[0] === p.key ? hold[1] : undefined })
    if (c.v.f & S.docked) return me.seat === 'pilot' ? on(ask('launch', 'Hold to take off', 0.8)) : undefined
    for (const s of fleet.crafts.values()) {
      if (s === c || s.v.f & S.dying || !hulls[s.v.k].deck) continue
      const open =
        s.v.f & (S.disabled | S.held) ||
        v.crew.some((p) => p.ship === s.id && p.faction === link.profile!.faction)
      if (open && far(s.pos.x, s.pos.y, s.pos.z) < 420 + hulls[s.v.k].radius)
        return on(ask('board:' + s.id, `Hold to board ${s.v.u}`, 1.2))
    }
    const st = stationOf(me.sector)
    if (st && far(...stations[st].at) < dockRange)
      return on(ask('dock', `Hold to dock at ${stations[st].name}`, 1))
    if (far(...orbitGate) < orbitRange)
      return on(ask('gate', `Hold to beam down to ${planets[me.sector].name}`, 1.1))
    for (const s of sector(me.sector).signals)
      if (far(...s.at) < 420) return on(ask('signal:' + s.id, `Hold to scan ${s.name}`, 1.6))
    return
  }
  if (!feet) return
  if (hold?.[0] === 'beamup') return { key: 'beamup', text: 'Beaming up', need: 2.2, on: hold[1], press: 'H' }
  if (me.seat) return
  let best: Prompt | undefined,
    top = 1e9
  const sin = Math.sin(feet.yaw),
    cos = Math.cos(feet.yaw)
  // Near things in front of the player win.
  const consider = (x: number, z: number, reach: number, make: () => Prompt | undefined, bias = 0) => {
    const dx = x - feet.x,
      dz = z - feet.z,
      d = Math.hypot(dx, dz)
    if (d > reach) return
    const s = d * (1.5 - (-dx * sin - dz * cos) / (d || 1)) + bias
    if (s >= top) return
    const p = make()
    if (!p) return
    top = s
    best = p
  }
  for (const o of spots) {
    if (
      Math.abs(o.x - feet.x) > 6 ||
      Math.abs(o.z - feet.z) > 6 ||
      (o.y !== undefined && Math.abs(o.y - feet.y) > 3.8)
    )
      continue
    consider(o.x, o.z, (o.r ?? 2) + 0.7, () => {
      const text = ready(o, v, link)
      return text ? ask('spot:' + o.id, text, needs[o.kind] ?? 0.5) : undefined
    })
  }
  if (me.place.startsWith('station:')) {
    const pads = decks[me.place.slice(8) as StationId].pads
    for (const b of v.bays) {
      const at = pads?.[b.pad]?.board
      if (!at) continue
      // Your own ship and the captain's win over a neighbour's.
      const mine = b.o === me.id,
        crew = v.crews.find((c) => c.captain === b.o),
        first = mine || (crew && crew.id === me.crewId)
      consider(
        at.x,
        at.z,
        first ? 6 : 5,
        () => {
          if (b.open) return ask('ship:' + b.i, mine ? `Board ${b.u}` : `Board ${b.u} with ${b.who}`, 0.5)
          if (!hulls[b.k].deck) return ask('', `${b.u} has one seat. Ask ${b.who} for a bigger ship`, 0)
          if (!crew) return ask('', `${b.who} is on another side. Press P and form a crew`, 0)
          return crew.members.length >= crewSize
            ? ask('', `${crew.name} is full`, 0)
            : ask('join:' + crew.id, crew.open ? `Join ${crew.name}` : `Ask to join ${crew.name}`, 0.5)
        },
        first ? -2 : 0,
      )
    }
  }
  for (const o of v.items)
    consider(o.x, o.z, 2.1, () =>
      o.k === 'saber' && !isForce(link.profile!.role)
        ? undefined
        : ask(
            'item:' + o.i,
            (o.by === me.id ? 'Pick up your ' : me.tool ? 'Swap for the ' : 'Take the ') +
              (o.k === 'saber' ? 'saber' : guns[o.k].name.toLowerCase()),
            0.3,
          ),
    )
  for (const c of crowd.wheels.values())
    consider(
      c.pos.x,
      c.pos.z,
      vehicles[c.v.k].radius + 1.9,
      () =>
        ask('car:' + c.id, (c.v.d ? 'Hop on the ' : 'Ride the ') + vehicles[c.v.k].name.toLowerCase(), 0.1),
      0.6,
    )
  const f = link.profile.faction
  for (const b of crowd.bodies.values()) {
    const o = b.v
    if (beasts[o.k]) continue
    consider(
      b.pos.x,
      b.pos.z,
      3,
      () => {
        const key = 'actor:' + o.i
        if (o.f & F.dead) return
        if (o.k === 'player')
          return o.f & F.down && !(o.f & F.hostile)
            ? ask(key, `Hold to help ${o.u ?? 'them'} up`, 3)
            : undefined
        if (o.f & F.down) return o.s === f ? ask(key, 'Hold to help the soldier up', 2.4) : undefined
        if (o.f & F.captive) return ask(key, 'Let them go', 0.4)
        if (o.f & F.target && f !== 'separatist' && o.k === 'citizen' && o.h < 0.95)
          return ask(key, 'Treat the patient', 1.8)
        if (o.f & F.target && f !== 'separatist' && o.k === 'citizen' && o.g === 4)
          return ask(key, 'Cut them loose', 1.4)
        if (o.f & F.target)
          return o.k === 'citizen' || o.k === 'captain'
            ? f === 'republic'
              ? undefined
              : ask(key, 'Take them prisoner', 1.1)
            : o.g || o.h < 0.35
              ? ask(key, 'Take them prisoner', 1.1)
              : undefined
        if (o.k === 'captain') return o.g || o.h < 0.5 ? ask(key, 'Arrest the captain', 1.1) : undefined
        if (o.k === 'citizen')
          return f === 'separatist' && !me.place.startsWith('station:')
            ? ask(key, 'Take a hostage', 1.1)
            : undefined
        return f === 'hunter' && o.g === 3 ? ask(key, 'Cuff them', 1.1) : undefined
      },
      0.3,
    )
  }
  // A friend's ship that is out there is one key away.
  if (!best && !hold) {
    const c = v.crews.find((c) => c.id === me.crewId),
      ship = c && c.captain !== me.id ? c.ship : me.own,
      place = me.place.startsWith('station:')
    if (place && ship && !v.bays.some((b) => b.i === ship))
      return {
        ...ask('ride', c && c.captain !== me.id ? `Beam aboard ${c.name}` : 'Beam aboard your ship', 1.5),
        press: 'H',
      }
  }
  if (best && hold?.[0] === best.key) best.on = hold[1]
  else if (hold) {
    const text = best?.key === hold[0] ? best.text : 'Hold on'
    return {
      key: hold[0],
      text: hold[0] === 'ride' ? 'Beaming aboard' : text,
      need: 1,
      on: hold[1],
      press: hold[0] === 'ride' ? 'H' : undefined,
    }
  }
  return best
}
