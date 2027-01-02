import { expect, it, vi } from 'vitest'
import { hostEngine } from '../apps/web/host-engine'
import type { HostReply, HostStart } from '../apps/web/host-protocol'
import { soloGames, type SoloGame } from '../apps/web/solo-protocol'
import { getGame } from '../packages/contracts/catalog'

const owner = { id: 'owner', name: 'Lina', handle: 'lina', avatar: 1 }
const guest = { id: 'guest', name: 'Mateo', handle: 'mateo', avatar: 2 }
const late = { id: 'late', name: 'Zara', handle: 'zara', avatar: 3 }
function start(game: SoloGame, save?: unknown): HostStart {
  return {
    type: 'start',
    matchId: 'match-1',
    player: owner,
    players: [owner, guest],
    options: { ...getGame(game)!.defaults },
    game,
    save,
  }
}
async function play(game: SoloGame, save?: unknown, saves?: Record<string, unknown>) {
  const replies: HostReply[] = []
  const engine = await hostEngine({ ...start(game, save), saves }, (reply) =>
    replies.push(structuredClone(reply)),
  )
  const views = (id: string) =>
    replies
      .filter((m) => m.type === 'view')
      .filter((m) => m.id === id)
      .map((m) => JSON.parse(m.json))
  const events = (id: string) =>
    replies
      .filter((m) => m.type === 'event')
      .filter((m) => m.id === id)
      .map((m) => m.data)
  return { engine, replies, views, events }
}

it.each(soloGames)('runs %s for the room creator and a guest', async (game) => {
  const { engine, replies, views, events } = await play(game)
  for (const id of [owner.id, guest.id]) {
    expect(views(id)).toHaveLength(1)
    engine.received(id)
  }
  engine.advance(100)
  for (const id of [owner.id, guest.id]) expect(views(id).length + events(id).length).toBeGreaterThan(1)
  engine.leave()
  const count = replies.length
  engine.advance(100)
  engine.refresh(guest.id)
  expect(replies).toHaveLength(count)
})

it('isolates player input and keeps simulating while a slow peer waits on an older view', async () => {
  const { engine, views } = await play('galaxykeepers')
  engine.action(guest.id, { type: 'ready', id: owner.id })
  engine.action(late.id, { type: 'ready', id: owner.id })
  engine.action(owner.id, null)
  engine.action(owner.id, ['ready'])
  for (let frame = 0; frame < 4; frame++) {
    engine.received(owner.id)
    engine.advance(100)
  }
  expect(views(owner.id)).toHaveLength(5)
  expect(views(guest.id)).toHaveLength(1)
  const own = views(owner.id).at(-1)
  expect(own.phase).toBe('choose')
  expect(own.crew).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: owner.id, picked: false }),
      expect.objectContaining({ id: guest.id, picked: true }),
    ]),
  )
  engine.action(owner.id, { type: 'ready' })
  engine.received(guest.id)
  engine.advance(100)
  expect(views(guest.id)).toHaveLength(2)
  expect(views(guest.id).at(-1).phase).toBe('space')
  const guestHero = own.crew.find((c: { id: string }) => c.id === guest.id).hero
  expect(views(guest.id).at(-1).me.body.hero).toBe(guestHero)
  engine.leave()
})

it('uses the current roster after loading, including late joins, removals and reconnects', async () => {
  const initial = start('fifth-line')
  const replies: HostReply[] = []
  const loading = hostEngine(initial, (r) => replies.push(structuredClone(r)))
  initial.players = [owner, late]
  const engine = await loading
  const count = (id: string) => replies.filter((m) => m.type === 'view' && m.id === id).length
  expect(count(guest.id)).toBe(0)
  expect(count(late.id)).toBe(1)
  engine.refresh(late.id)
  expect(count(late.id)).toBe(2)
  engine.players([guest, owner])
  expect(count(guest.id)).toBe(1)
  replies.length = 0
  engine.refresh(late.id)
  engine.action(late.id, { type: 'input' })
  engine.advance(100)
  expect(replies.some((m) => 'id' in m && m.id === late.id)).toBe(false)
  expect(replies.some((m) => m.type === 'event' && m.id === guest.id)).toBe(true)
  engine.leave()
})

it('shows a spectator the game of the player they follow, without a say in it', async () => {
  const { engine, replies, views } = await play('mareas')
  const last = () => replies.filter((m) => m.type === 'view' && m.id === late.id).at(-1)
  engine.players([owner, guest], {}, { [late.id]: guest.id })
  expect(last()).toMatchObject({ eyes: guest.id })
  expect(views(late.id).at(-1)).toEqual(views(guest.id)[0])
  engine.received(late.id)
  engine.action(late.id, { type: 'putt', aim: 0, power: 0.5 })
  engine.players([owner, guest], {}, { [late.id]: owner.id })
  expect(last()).toMatchObject({ eyes: owner.id })
  engine.received(late.id)
  // With a seat of their own the view is theirs again.
  engine.players([owner, guest, late])
  expect(last()).not.toHaveProperty('eyes')
  engine.leave()
})

it('gives every player their own progress and keeps it private, even when a new guest joins', async () => {
  const save = {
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
  const { engine, views, events, replies } = await play('ocean', undefined, { [owner.id]: save })
  expect(views(owner.id)[0].saved).toEqual(save)
  expect(views(guest.id)[0].saved).toBeUndefined()
  engine.action(guest.id, { type: 'spawn', key: 'shark', id: 'open', n: 1 })
  engine.action(guest.id, { type: 'sense' })
  expect(events(guest.id)).toContainEqual(expect.objectContaining({ type: 'sense' }))
  expect(events(owner.id)).not.toContainEqual(expect.objectContaining({ type: 'sense' }))
  const other = { ...save, growth: 4000 }
  engine.players([owner, late], { [late.id]: other, [owner.id]: other })
  expect(views(late.id)[0].saved).toEqual(other)
  expect(JSON.stringify(views(owner.id))).not.toContain('4000')
  const kept = (id: string) =>
    replies.flatMap((m) => (m.type === 'progress' && m.id === id ? [m.data as typeof save] : []))
  expect(kept(guest.id).every((s) => s.kind === 'shark')).toBe(true)
  engine.action(owner.id, { type: 'resume' })
  engine.action(late.id, { type: 'resume' })
  engine.leave()
  expect(kept(owner.id)).toEqual([save])
  expect(kept(late.id)).toEqual([other])
  expect(replies.filter((m) => m.type === 'save')).toHaveLength(0)
})

it('ends a game once, with only the human participants in results', async () => {
  const clock = vi.spyOn(Date, 'now')
  try {
    const { engine, replies } = await play('fifth-line')
    clock.mockReturnValue(Date.now() + 10 * 60_000)
    engine.advance(100)
    engine.advance(100)
    engine.leave()
    const finishes = replies.filter((m) => m.type === 'finish')
    expect(finishes).toHaveLength(1)
    expect(finishes[0].scores.map((s) => s.id)).toEqual([owner.id, guest.id])
  } finally {
    clock.mockRestore()
  }
})
