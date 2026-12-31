import { clamp } from '../common/net'
import type { World } from '../common/stage'
import { kinds, type Kind } from './data'
import type { Full } from './scene'

// Sparse, softly pitched calls. Frequency contours in Hz, duration, delay
// and relative level. Playback follows a nearby animal on the listener's side
// of the surface, never an invisible source across the map.
type Phrase = [number[], number, number, number]
const calls: Partial<Record<Kind, Phrase[]>> = {
  whale: [
    [[94, 101, 126, 151, 125, 75], 3.4, 0, 1],
    [[191, 208, 254, 303, 250, 150], 3.4, 0, 0.19],
  ],
  orca: [
    [[360, 450, 480, 390, 320], 0.84, 0, 0.48],
    [[400, 530, 600, 490], 0.52, 1.14, 0.25],
  ],
  dolphin: [
    [[780, 1080, 1380, 1050], 0.28, 0, 0.19],
    [[1040, 1410, 810], 0.18, 0.39, 0.18],
  ],
  penguin: [
    [[270, 362, 356, 280], 0.33, 0, 0.46],
    [[550, 714, 706, 560], 0.33, 0, 0.18],
    [[220, 335, 245], 0.22, 0.48, 0.32],
  ],
  gull: [
    [[760, 1090, 990, 718, 610], 0.54, 0, 0.27],
    [[670, 980, 806], 0.26, 0.77, 0.18],
  ],
  monkSeal: [[[182, 193, 160, 114], 0.47, 0, 0.39]],
  seal: [[[144, 123, 118, 104, 77], 0.7, 0, 0.72]],
}
export class WildlifeCalls {
  private delay = 2
  private output?: GainNode
  update(w: World, v: Full, deep: boolean, dt: number) {
    const c = w.audio.ctx
    if (!c || c.state !== 'running') return
    const level = w.props.paused || !v.me ? 0 : w.props.volume
    if (!this.output) {
      this.output = c.createGain()
      this.output.gain.value = level
      this.output.connect(c.destination)
    }
    this.output.gain.setTargetAtTime(level, c.currentTime, 0.03)
    if (!level || (this.delay -= dt) > 0) return
    this.delay = 2
    const eye = w.camera.position
    let range = 78,
      voice: Phrase[] | undefined,
      pan = 0
    for (const row of v.a) {
      const call = calls[kinds[row.k]]
      if (!call || deep !== row.y < 0) continue
      const dx = row.x - eye.x,
        dz = row.z - eye.z,
        d = Math.hypot(dx, dz, row.y - eye.y)
      if (d < range) {
        voice = call
        range = d
        const right = w.camera.matrixWorld.elements
        pan = clamp((dx * right[0] + dz * right[2]) / Math.max(d, 1), -0.8, 0.8)
      }
    }
    if (!voice) return
    this.delay = 7 + Math.random() * 10
    const rate = 0.92 + Math.random() * 0.16
    for (const [notes, length, delay, gain] of voice) {
      const wave = c.createOscillator(),
        envelope = c.createGain(),
        stereo = c.createStereoPanner(),
        start = c.currentTime + delay,
        end = start + length
      wave.frequency.setValueCurveAtTime(new Float32Array(notes.map((f) => f * rate)), start, length)
      envelope.gain.setValueAtTime(0, start)
      envelope.gain.linearRampToValueAtTime(0.045 * gain * (1 - range / 80), start + length * 0.28)
      envelope.gain.exponentialRampToValueAtTime(0.00001, end)
      stereo.pan.value = pan
      wave.connect(envelope).connect(stereo).connect(this.output)
      wave.start(start)
      wave.stop(end)
    }
  }
}
