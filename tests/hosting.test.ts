import { expect, it } from 'vitest'
import { soloEngine } from '../apps/web/solo-engine'
import { soloGames, type SoloReply } from '../apps/web/solo-protocol'
import { getGame } from '../packages/contracts/catalog'
import { liveWriter } from '../apps/server/live'
import { privateAddress, lanAddress } from '../apps/server/lan-address'
import type { HubState } from '../packages/contracts'

const player = { id: 'mate', name: 'Kai', handle: 'kai', avatar: 2 }

it.each(soloGames)('runs the %s simulation with just the local profile', async (game) => {
  const manifest = getGame(game)!
  const options = { ...manifest.defaults }
  if (manifest.practice) options.mode = 'practice'
  expect(manifest.validate(options)).toBe(true)
  expect(manifest.limits(options)[0]).toBe(1)
  const messages: SoloReply[] = []
  const engine = await soloEngine(
    { type: 'start', game, options, player, matchId: 'test', save: undefined },
    (m) => messages.push(structuredClone(m)),
  )
  const views = () => messages.filter((m) => m.type === 'view').map((m) => JSON.parse(m.json))
  expect(views()).toHaveLength(1)
  if (game === 'galaxykeepers') engine.action({ type: 'ready' })
  for (let i = 0; i < 5; i++) engine.advance(100)
  expect(views()).toHaveLength(1)
  engine.received()
  engine.advance(100)
  expect(views().length + messages.filter((m) => m.type === 'event').length).toBeGreaterThan(1)
  if (game === 'galaxykeepers') expect(views().at(-1).phase).toBe('space')
  engine.leave()
  const count = messages.length
  engine.advance(100)
  expect(messages).toHaveLength(count)
})

it('keeps a solo world and the player’s own progress apart', async () => {
  const animal = {
    kind: 'fish',
    coat: 0,
    growth: 2500,
    zone: 'open',
    start: 0,
    visited: 0,
    stops: 0,
    meals: 0,
    offDiet: 0,
    prime: false,
  }
  const messages: SoloReply[] = []
  const options = { ...getGame('ocean')!.defaults }
  const engine = await soloEngine(
    { type: 'start', game: 'ocean', options, player, matchId: 'test', save: { world: 1 }, progress: animal },
    (m) => messages.push(structuredClone(m)),
  )
  engine.action({ type: 'resume' })
  engine.leave()
  expect(messages.filter((m) => m.type === 'progress')).toEqual([{ type: 'progress', data: animal }])
  expect(messages.some((m) => m.type === 'save')).toBe(false)
})

it('keeps the latest view under backpressure, preserves events and cancels stale views on exit', () => {
  const sent: unknown[] = []
  let done: () => void = () => {}
  const write = liveWriter((json, complete) => {
    if (complete) done = complete
    const m = JSON.parse(json)
    sent.push(m.type === 'view' ? m.state : m.type)
  })
  const view = (state: number) => write({ type: 'view', matchId: 'game', state })
  view(1)
  view(2)
  view(3)
  write({ type: 'game', matchId: 'game', data: { action: 'hit' } })
  expect(sent).toEqual([1, 'game'])
  done()
  expect(sent).toEqual([1, 'game', 3])
  view(4)
  write({ type: 'state', state: {} as HubState })
  done()
  expect(sent).toEqual([1, 'game', 3, 'state'])
  view(5)
  expect(sent.at(-1)).toBe(5)
})

it('keeps the latest relayed frame without suppressing events and signaling', () => {
  const sent: string[] = []
  let done = () => {}
  const write = liveWriter((json, complete) => {
    if (complete) done = complete
    const data = JSON.parse(JSON.parse(json).data)
    sent.push(data.kind + data.seq)
  })
  const pass = (kind: string, seq: number) =>
    write({ type: 'peer', roomId: 'room', from: 'host', data: JSON.stringify({ kind, seq }) })
  pass('view', 1)
  pass('view', 2)
  pass('event', 3)
  pass('signal', 4)
  pass('view', 5)
  expect(sent).toEqual(['view1', 'event3', 'signal4'])
  done()
  expect(sent.at(-1)).toBe('view5')
})

it('hosts only on a private interface on this computer', () => {
  for (const ip of ['0.0.0.0', '127.0.0.1', '172.15.0.1', '172.32.0.1', '8.8.8.8', '10.256.1.1', '::'])
    expect(privateAddress(ip)).toBe(false)
  for (const ip of ['10.0.0.1', '172.16.0.1', '172.31.8.2', '192.168.1.42'])
    expect(privateAddress(ip)).toBe(true)
  expect(() => lanAddress('192.168.1.2', {})).toThrow()
  const adapter = (address: string) => ({
    family: 'IPv4' as const,
    internal: false,
    address,
    netmask: '255.255.255.0',
    mac: '',
    cidr: null,
  })
  const adapters = { vEthernet: [adapter('172.28.0.1')], Wifi: [adapter('192.168.1.21')] }
  expect(lanAddress('', adapters).address).toBe('192.168.1.21')
  expect(lanAddress('172.28.0.1', adapters).name).toBe('vEthernet')
})
