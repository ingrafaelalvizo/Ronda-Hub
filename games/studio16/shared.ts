export const PPQ = 480
export const TRACKS = [
  'Piano',
  'Bass',
  'Guitar',
  'Drums',
  'Synth',
  'Sampler',
  'Input 1',
  'Input 2',
]
export const COLORS = ['#ffba69', '#81dbac', '#ff9385', '#bd9bff', '#79ccf8', '#f08dbd', '#f4df88', '#90d4d5']
export const DRUMS = ['Kick', 'Snare', 'Hi-hat', 'Open', 'High tom', 'Low tom', 'Splash', 'Bell']
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (i) => i.toString(16).padStart(2, '0')).join('')
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b))
export const wrap = (x: number, length: number) => ((x % length) + length) % length
export type Note = {
  id: string
  author: string
  at: number
  duration: number
  original: number
  pitch: number
  velocity: number
}
export type Clip = {
  id: string
  author: string
  at: number
  blob: string
  offset: number
  length: number
  fade: number
}
export type Take = { notes: Note[]; clips: Clip[] }
export type Mix = { gain: number; pan: number; mute: boolean; solo: boolean; delay: number; reverb: number }
export type Track = Take & Mix & { rev: number; takes: Take[] }
export type Project = {
  version: 1
  title: string
  tracks: Track[]
  saved: number
  bars: number
  meter: number
  bpm: number
  tempoMap: { version: number; bpm: number }[]
  exportOK: Record<string, boolean>
  listeners: string[]
}
export type Transport = {
  playing: boolean
  start: number
  tick: number
  loop: boolean
  generation: number
  waitingUntil?: number
}
export type Artist = { track: number; recording: boolean; ready: boolean; armed: number }
export type VoiceStatus = { session: string; live: boolean; muted: boolean }
export type Signal = {
  type: 'rtc'
  from: string
  target: string
  session: string
  recipient: string
  kind: 'offer' | 'answer'
  sdp: string
}
export type Studio = {
  challenge?: {
    bars: number
    first?: Clip
    beatBy?: string
    instrumentBy?: string
    original?: boolean
  }
  project: Project
  transport: Transport
  artists: Record<string, Artist>
  owner: string
  undo: boolean
  redo: boolean
  voiceAllowed: boolean
  voice: Record<string, VoiceStatus>
}
export const patterns = [
  { name: 'March', steps: [0, 4, 8, 12] },
  { name: 'Syncopation', steps: [0, 3, 6, 8, 11, 14] },
  { name: 'Offbeat', steps: [2, 6, 10, 14, 15] },
]
// Comparison is a listening mode. All clips, track settings and exports stay intact.
export function monitorState(s: Studio): Studio {
  const first = s.challenge?.first
  if (!s.challenge?.original || !first) return s
  const project = {
    ...s.project,
    tracks: s.project.tracks.map((track, index) => ({
      ...track,
      notes: [],
      clips: index === 6 ? [{ ...first, at: 0 }] : [],
      solo: false,
      mute: index !== 6,
      gain: 1,
      pan: 0,
      reverb: 0,
      delay: 0,
    })),
  }
  return { ...s, project }
}
export const loopSize = (p: Project) => p.bars * p.meter * PPQ
export const tickRate = (p: Project) => (p.bpm * PPQ) / 60
export const position = (s: Studio, ms: number) =>
  s.transport.tick + (s.transport.playing ? ((ms - s.transport.start) * tickRate(s.project)) / 1000 : 0)
export const current = (s: Studio, ms: number) => wrap(Math.max(0, position(s, ms)), loopSize(s.project))
export function project(bars = 8): Project {
  return {
    version: 1,
    title: 'Session 01',
    saved: 0,
    bars,
    meter: 4,
    bpm: 108,
    tempoMap: [{ version: 1, bpm: 108 }],
    exportOK: {},
    listeners: [],
    tracks: TRACKS.map(() => ({
      gain: 0.8,
      pan: 0,
      mute: false,
      solo: false,
      delay: 0,
      reverb: 0.07,
      rev: 0,
      takes: [],
      notes: [],
      clips: [],
    })),
  }
}
export function canExport(p: Project, me: string, index?: number) {
  const included = p.tracks.filter((t, i) => (index !== undefined ? index === i : audible(p, t)))
  return included.every((t) => [...t.clips, ...t.notes].every((n) => n.author === me || p.exportOK[n.author]))
}
export const audible = (p: Project, t: Track) => !t.mute && (!p.tracks.some((t) => t.solo) || t.solo)
export const hasContent = (t: Take) => Boolean(t.notes.length + t.clips.length)
export function quantize(n: Note, snap: number, strength: number, length: number): Note {
  const grid = Math.round(n.original / snap) * snap
  return { ...n, at: clamp(Math.round(n.original + (grid - n.original) * strength), 0, length - 1) }
}
export function split(c: Clip, seconds: number, p: Project): Clip[] {
  if (seconds <= 0 || seconds >= c.length) return [c]
  return [
    { ...c, length: seconds },
    {
      ...c,
      id: uid(),
      offset: c.offset + seconds,
      at: c.at + Math.round(tickRate(p) * seconds),
      length: c.length - seconds,
    },
  ]
}
