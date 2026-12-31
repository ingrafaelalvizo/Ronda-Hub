import { it, expect } from 'vitest'
import createStudio from './server'
import {
  PPQ,
  project,
  monitorState,
  quantize,
  canExport,
  current,
  loopSize,
  tickRate,
  split,
  uid,
  type Studio,
  type Take,
  type Note,
  type Project,
} from './shared'
import type { Player } from '../../packages/game-sdk'
import { midi } from './format'
const people = ['ale', 'bea', 'cam'].map((id, i): Player => ({ name: id, id, handle: id, avatar: i }))
function setup(saved?: Project, canHear?: (a: string, b: string) => boolean, free = false) {
  let time = 2000
  const events: unknown[] = []
  const api = createStudio({
    ownerId: 'ale',
    matchId: 'm1',
    players: () => people,
    load: () => saved,
    now: () => time,
    canHear,
    save: (p) => {
      saved = structuredClone(p) as Project
    },
    emit: (e) => events.push(e),
    changed: () => {},
    finish: () => {},
    ownsAudio: (user, id) => user === 'bea' && id === 'wav1',
    hasAudio: () => true,
    options: free ? { bars: 8, mode: 'free' } : { bars: 8 },
  })
  people.forEach(api.join)
  const state = () => api.view('ale') as Studio
  const issue = (
    index: number,
    take: Take,
    user = 'ale',
    rev = state().project.tracks[index].rev,
    recording = false,
  ) => api.action(user, { type: 'track', rev, index, ...take, recording })
  return { api, state, issue, events, save: () => saved, advance: (ms: number) => (time += ms) }
}
it('keeps the shared loop length and editor when a legacy relay is requested during free play', () => {
  const { api, state } = setup(undefined, undefined, true)
  api.action('ale', { type: 'challenge', run: 'start' })
  expect(state().challenge).toBeFalsy()
  expect(state().project.bars).toBe(8)
})
const key = (at = 15): Note => ({
  id: uid(),
  author: 'fake',
  pitch: 60,
  at,
  original: at,
  velocity: 0.9,
  duration: PPQ,
})
const note = () => ({ notes: [key()], clips: [] })
const clip = { id: 'clip1', author: 'fake', at: 0, blob: 'wav1', offset: 0, length: 2, fade: 0.04 }
const voice = { notes: [], clips: [clip] }
it('builds a two-bar rhythm with three distinct authors and compares it without changing consent or losing the original', () => {
  const { api, state, issue, save } = setup()
  api.action('ale', { type: 'challenge', run: 'start' })
  expect(state().project.bars).toBe(2)
  api.action('bea', { type: 'arm', index: 6, count: false })
  issue(6, { notes: [], clips: [{ ...clip, length: 4.45 }] }, 'bea', 0, true)
  expect(state().challenge?.first?.author).toBe('bea')
  const rhythm = { type: 'beat', pattern: 1, offset: 0.1, rev: 0 }
  api.action('bea', rhythm)
  expect(state().challenge?.beatBy).toBeUndefined()
  api.action('cam', rhythm)
  expect(state().project.tracks[5].notes).toHaveLength(12)
  expect(state().project.tracks[5].clips[0].author).toBe('bea')
  expect(canExport(state().project, 'cam')).toBe(false)
  api.action('ale', { type: 'arm', index: 0, count: false })
  issue(0, note(), 'ale', 0, true)
  expect(state().challenge?.instrumentBy).toBe('ale')
  api.action('cam', { type: 'challenge', run: 'original' })
  expect(monitorState(state()).project.tracks[5].mute).toBe(true)
  api.action('bea', { type: 'challenge', run: 'mix' })
  expect(monitorState(state()).project.tracks[5].mute).toBe(false)
  expect(save()?.bars).toBe(8)
  api.action('ale', { type: 'challenge', run: 'end' })
  expect(state().project.bars).toBe(8)
})
it('signals LAN audio only with mutual opt-in and room eligibility', () => {
  let blocked = false
  const { api, events } = setup(undefined, (a, b) => a !== 'cam' && b !== 'cam' && (!blocked || a === b))
  const opt = (session: string) =>
    api.action(session, { type: 'voice', status: { session, live: false, muted: false } })
  const offer = {
    type: 'rtc',
    target: 'bea',
    session: 'ale',
    recipient: 'bea',
    kind: 'offer',
    sdp: 'v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',
  }
  opt('ale')
  api.action('ale', offer)
  expect(events).toHaveLength(0)
  opt('bea')
  api.action('ale', { ...offer, sdp: offer.sdp + 'm=video 9 RTP/AVP 99\r\n' })
  expect(events).toHaveLength(0)
  api.action('ale', offer)
  expect(events).toHaveLength(1)
  blocked = true
  expect(Object.keys((api.view('ale') as Studio).voice)).toEqual(['ale'])
  api.action('ale', offer)
  expect(events).toHaveLength(1)
  expect((api.view('cam') as Studio).voiceAllowed).toBe(false)
})
it('reserves a track, merges edits, restores the recorded take after restarting, and checks author consent', () => {
  const { api, state, issue, save } = setup()
  api.action('ale', { type: 'arm', index: 0, count: true })
  api.action('bea', { type: 'arm', index: 0, count: true })
  expect(state().artists.bea.recording).toBe(false)
  api.action('bea', { type: 'arm', index: 6, count: false })
  expect(api.busy?.()).toBeTruthy()
  issue(2, note(), 'cam')
  issue(0, note(), 'cam')
  expect(state().project.tracks[0].rev).toBe(0)
  issue(0, note(), 'ale', 0, true)
  issue(6, voice, 'bea', 0, true)
  expect(api.busy?.()).toBeFalsy()
  const p = state().project
  expect(p.tracks[0].notes[0].author).toBe('ale')
  expect(p.tracks[6].clips[0].author).toBe('bea')
  expect(p.tracks[2].notes[0].author).toBe('cam')
  issue(6, { notes: [], clips: [{ ...clip, blob: 'forged' }] }, 'cam')
  expect(p.tracks[6].clips[0].blob).toBe('wav1')
  expect(canExport(p, 'ale')).toBe(false)
  for (const id of ['bea', 'cam']) api.action(id, { type: 'consent', agree: true })
  expect(canExport(p, 'ale')).toBe(true)
  api.action('bea', { type: 'arm', index: 6, count: false })
  issue(6, { notes: [], clips: [{ ...clip, offset: 0.35 }] }, 'bea', 1, true)
  expect(p.tracks[6].takes[0].clips[0].offset).toBe(0)
  api.action('cam', { type: 'take', index: 6, rev: 2, take: 0 })
  api.action('ale', { type: 'save', title: 'El taller' })
  const back = setup(save()).state()
  expect(back.project.title).toBe('El taller')
  expect(back.project.tracks[6].clips[0].offset).toBe(0)
  expect(back.project.tracks[0].notes.length).toBe(1)
})
it('isolates undo by author, saves stale edits as a take and refuses listener writes', () => {
  const { api, issue, state } = setup()
  issue(0, note())
  issue(2, note(), 'bea')
  api.action('ale', { type: 'history', redo: false })
  const p = state().project
  expect(p.tracks[0].notes.length).toBe(0)
  expect(p.tracks[2].notes.length).toBe(1)
  api.action('ale', { type: 'history', redo: true })
  issue(0, note(), 'bea')
  issue(0, note(), 'cam', 1)
  expect(p.tracks[0].takes[0].notes[0].author).toBe('cam')
  api.action('ale', { type: 'history', redo: false })
  expect(p.tracks[0].notes[0].author).toBe('bea')
  api.action('ale', { type: 'role', user: 'cam', listener: true })
  issue(1, note(), 'cam')
  expect(p.tracks[1].notes).toHaveLength(0)
})
it('waits for audio before shared playback, with cancel and a bounded wait for slow clients', () => {
  const { api, state, advance } = setup()
  const play = () => api.action('ale', { type: 'transport', run: 'play' })
  const ready = (id: string, value = true) => api.action(id, { type: 'select', index: 0, ready: value })
  ready('ale')
  ready('bea')
  play()
  advance(2000)
  play()
  expect(state().transport.waitingUntil).toBe(4500)
  expect(state().transport.playing).toBe(false)
  ready('cam')
  api.tick?.(1 / 60)
  expect(state().transport.start).toBe(4180)
  expect(state().transport.playing).toBe(true)
  api.action('ale', { type: 'transport', run: 'stop' })
  ready('cam', false)
  play()
  api.action('bea', { type: 'transport', run: 'pause' })
  advance(3000)
  api.tick?.(1 / 60)
  expect(state().transport.playing).toBe(false)
  play()
  advance(2501)
  api.tick?.(1 / 60)
  expect(state().transport.playing).toBe(true)
})
it('keeps the tick phase over 10 simulated minutes, independent of packet arrival', () => {
  const { api, state } = setup()
  for (const person of people) api.action(person.id, { type: 'select', index: 0, ready: true })
  for (const bpm of [60, 108, 157]) {
    api.action('ale', { type: 'tempo', bpm, bars: 8, meter: 4 })
    api.action('ale', { type: 'transport', run: 'play' })
    const s = state()
    for (const rtt of [30, 80, 150]) {
      for (let i = 0; i < 600; i++) {
        const ms = s.transport.start + i * 1000
        const event = { at: current(s, ms), arrival: ms + rtt / 2 }
        expect(event.at).toBeCloseTo((i * tickRate(s.project)) % loopSize(s.project), 5)
      }
    }
  }
})
it('quantizes reversibly, splits source offsets and writes a MIDI sequence', () => {
  const p = project(),
    n = key(266)
  expect(quantize(quantize(n, 120, 1, 400), 120, 0, 400).at).toBe(266)
  const [, tail] = split(clip, 0.5, p)
  expect(tail.offset).toBe(0.5)
  expect(tail.at).toBe((PPQ * p.bpm) / 120)
  p.tracks[2].notes.push(n)
  const bytes = midi(p)
  expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd')
  expect([...bytes]).toContain(146)
})
