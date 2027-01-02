import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { hasLocal, moveLocal, openSlot } from './saves'

const animal = (growth: number) => ({
  kind: 'fish',
  coat: 0,
  growth,
  zone: 'open',
  start: 0,
  visited: 0,
  stops: 0,
  meals: 0,
  offDiet: 0,
  prime: false,
})
const hide = (o: object, name: string, value: unknown) => Object.defineProperty(o, name, { value })
let disk: Record<string, string>
const get = (name: string) => JSON.parse(disk[name] ?? 'null')
const put = (name: string, value: unknown) => (disk[name] = JSON.stringify(value))
const calls: { url: string; body?: any }[] = []
let reply: (url: string, body?: any) => object
beforeEach(() => {
  vi.useFakeTimers()
  disk = {}
  hide(disk, 'getItem', (k: string) => disk[k] ?? null)
  hide(disk, 'setItem', (k: string, v: string) => void (disk[k] = v))
  hide(disk, 'removeItem', (k: string) => void delete disk[k])
  vi.stubGlobal('localStorage', disk)
  vi.stubGlobal('sessionStorage', disk)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' })
  calls.length = 0
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ url, body })
    const answer = reply(url, body)
    return Response.json(answer, { status: (answer as { status?: number }).status ?? 200 })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('moving guest games never replaces better progress or worlds of the account', () => {
  put('ronda-solo/guest/ocean', animal(4000))
  put('ronda-solo/guest/beyonders', {
    version: 1,
    players: { guest: { faction: 'republic', xp: 5 }, pal: {} },
  })
  put('ronda-solo/guest/aleta', { turn: 1 })
  put('ronda-progress/guest/mechanic', { data: { version: 1, best: { a: 1 } }, sent: true, seen: 4 })
  put('ronda:medals:guest:ocean', ['Diver'])
  put('ronda-progress/me/ocean', { data: animal(9000), sent: false })
  put('ronda-solo/me/aleta', { turn: 50 })
  put('ronda:medals:me:ocean', ['Shark'])
  expect(hasLocal('guest')).toBe(true)
  moveLocal('guest', 'me')
  expect(get('ronda-progress/me/ocean').data.growth).toBe(9000)
  expect(get('ronda-solo/me/aleta')).toEqual({ turn: 50 })
  expect(get('ronda-solo/guest/aleta')).toEqual({ turn: 1 })
  expect(get('ronda-solo/me/beyonders').players).toEqual({ me: { faction: 'republic', xp: 5 }, pal: {} })
  expect(get('ronda-progress/me/beyonders')).toEqual({ data: { faction: 'republic', xp: 5 }, sent: false })
  expect(get('ronda-progress/me/mechanic')).toEqual({ data: { version: 1, best: { a: 1 } }, sent: false })
  expect(get('ronda:medals:me:ocean').sort()).toEqual(['Diver', 'Shark'])
})

test('a guest’s progress never leaves the browser', async () => {
  const slot = await openSlot('guest', 'ocean', false, () => {})
  slot.save(animal(3000))
  slot.close()
  await vi.advanceTimersByTimeAsync(120_000)
  expect(get('ronda-progress/guest/ocean').data.growth).toBe(3000)
  expect(calls).toEqual([])
})

test('a copy that the server cannot accept makes way for the account', async () => {
  put('ronda-progress/me/ocean', { data: animal(1e9), sent: false })
  reply = (_, body) => (body ? { status: 422 } : { saves: {} })
  const slot = await openSlot('me', 'ocean', true, () => {})
  await vi.advanceTimersByTimeAsync(60_000)
  expect(slot.data).toBeUndefined()
  expect(get('ronda-progress/me/ocean')).toBeNull()
  expect(calls.filter((c) => c.body)).toHaveLength(1)
})

test('an account starts from the copy with more progress and sends changes in small groups', async () => {
  let at = 10
  reply = (_, body) => (body ? { at: ++at } : { saves: { ocean: { at, data: animal(5000) } } })
  put('ronda-progress/me/ocean', { data: animal(3000), sent: false })
  const notes: string[] = []
  const slot = await openSlot('me', 'ocean', true, (m) => notes.push(m))
  expect(slot.data?.growth).toBe(5000)
  expect(notes).toEqual([expect.stringMatching(/Your account has more progress/)])
  for (let i = 1; i <= 50; i++) slot.save(animal(5000 + i))
  await vi.advanceTimersByTimeAsync(3000)
  const posts = () => calls.filter((c) => c.body)
  expect(posts()).toHaveLength(1)
  expect(posts()[0].body).toEqual({ data: animal(5050), seen: 10 })
  slot.save(animal(5050))
  await vi.advanceTimersByTimeAsync(60_000)
  expect(posts()).toHaveLength(1)
  slot.save(animal(5100))
  slot.close()
  expect(posts()).toHaveLength(2)
  expect(posts()[1].body).toEqual({ data: animal(5100), seen: 11 })
})
