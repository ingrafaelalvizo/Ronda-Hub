// For tests: walk from the station to your own ship, sit down and take off, using only real actions.
import type { Sim } from './sim'

export function takeOff(sim: Sim, id: string) {
  const p = sim.players.get(id)!
  const use = (key: string, done: () => boolean) => {
    sim.action(id, { type: 'hold', key, on: true })
    for (let i = 0; i < 240 && !done(); i++) sim.tick(1 / 60)
  }
  const go = (kind: string, done: () => boolean) => {
    const o = sim.spots(p.place).find((s) => s.kind === kind)!
    Object.assign(p.actor, { x: o.x, z: o.z })
    use('spot:' + o.id, done)
  }
  if (p.place.startsWith('station:')) go('exit', () => p.place.startsWith('ship:'))
  if (!p.seat) go('pilot', () => p.seat === 'pilot')
  if (sim.shipOf(p.ship)?.docked) use('launch', () => !sim.shipOf(p.ship)?.docked)
}
