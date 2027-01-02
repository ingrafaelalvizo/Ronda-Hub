// Responsive online movement. The client runs the same step function as the server for its own actor,
// then replays unconfirmed inputs whenever an authoritative state arrives.
//
// Server: keep `ack` (the highest input sequence applied) next to each actor and send both.
// Client: const p = new Predictor(step, clone); each fixed tick call p.push(input) and send {seq, ...input}.
//         On a new snapshot call p.confirm(serverActor, ack). Draw p.view().
const places = ['x', 'y', 'z']
export type Timed<I> = { seq: number; input: I }
export class Predictor<S extends object, I> {
  state?: S
  seq = 0
  private pending: Timed<I>[] = []
  private error: Record<string, number> = {}
  constructor(
    private step: (state: S, input: I, dt: number) => void,
    private clone: (state: S) => S = structuredClone,
    readonly dt = 1 / 60,
    private smooth: (keyof S & string)[] = ['x', 'y', 'z'] as (keyof S & string)[],
  ) {}
  push(input: I) {
    const item = { seq: ++this.seq, input }
    this.pending.push(item)
    if (this.pending.length > 180) this.pending.shift()
    if (this.state) this.step(this.state, input, this.dt)
    return item
  }
  confirm(server: S, ack: number) {
    // A reloaded client resumes the live seat's sequence. Reusing old numbers
    // makes the server discard every new move until the counter catches up.
    if (ack > this.seq) this.seq = ack
    const before = this.view()
    this.pending = this.pending.filter((p) => p.seq > ack)
    const next = this.clone(server)
    for (const p of this.pending) this.step(next, p.input, this.dt)
    this.state = next
    if (!before) return
    // Hide small corrections. A teleport or respawn snaps immediately.
    let far = 0
    for (const k of this.smooth) {
      const e = Number(before[k]) - Number(next[k])
      this.error[k] = Number.isFinite(e) ? e : 0
      far += this.error[k] ** 2
    }
    if (far > 16) this.error = {}
  }
  // Call once per rendered frame before `view`.
  settle(dt: number) {
    for (const k in this.error) this.error[k] *= Math.exp(-dt * 12)
  }
  view(): S | undefined {
    if (!this.state) return
    const v = { ...this.state } as Record<string, unknown>
    for (const k in this.error) v[k] = Number(v[k]) + this.error[k]
    return v as S
  }
}
// How late updates from the server arrive. The hub notes every one, and the timelines of a game share it.
// Steady lateness is only latency. What makes others stutter is the variation, so the delay follows that.
export class Stream {
  private late: number[] = []
  private key = ''
  private moment = 0
  private heard = -Infinity
  base = 0 // from the sender's clock to ours, for an update that did not wait anywhere
  jitter = 0 // milliseconds that the slow ones come in later than that
  // `sent` is the sender's clock in milliseconds. `key` tells one sender from the next.
  note(sent: number | undefined, key = '', now = performance.now()) {
    if (sent === undefined || !Number.isFinite(sent)) {
      this.heard = -Infinity
      return
    }
    const trip = now - sent
    // Another match, or a sender whose clock was set.
    if (key !== this.key || Math.abs(trip - this.base) > 5000) {
      this.key = key
      this.late = []
      this.jitter = 0
    }
    this.late.push(trip)
    if (this.late.length > 240) this.late.shift()
    this.base = Math.min(...this.late)
    const sorted = this.late.slice(-100).sort((a, b) => a - b)
    this.jitter = sorted[Math.floor(sorted.length * 0.95)] - this.base
    this.moment = sent
    this.heard = now
  }
  // When the update that is being applied would have arrived without any jitter.
  time(now: number) {
    return now - this.heard < 250 ? this.moment + this.base : now
  }
  // How far in the past to draw. Never more than a third of a second.
  delay(least: number, now: number) {
    return now - this.heard < 5000 ? Math.min(340, Math.max(least, 58 + this.jitter)) : least
  }
}
export const stream = new Stream()

// Timeline for remote actors. Renders slightly in the past so motion stays smooth under jitter.
export class Timeline<S extends Record<string, unknown>> {
  private list: { t: number; s: S }[] = []
  private lag?: number
  private last = 0
  private shown?: Record<string, number>
  private guessed = false
  private error: Record<string, number> = {}
  constructor(
    readonly delay = 90, // milliseconds, more while the connection is uneven
    private angles: string[] = ['a', 'yaw', 'heading', 'pitch', 'roll', 'dir'],
    private clock = stream,
  ) {}
  push(s: S, now = performance.now()) {
    const t = this.clock.time(now),
      end = this.list.at(-1)
    if (end && t <= end.t) {
      // The same update again, or a clock that settled a little earlier.
      if (end.t - t < 400) end.s = s
      else this.list = [{ t, s }]
      return
    }
    this.list.push({ t, s })
    if (this.list.length > 40) this.list.shift()
  }
  at(now = performance.now()): S | undefined {
    if (!this.list.length) return
    const dt = Math.min(100, Math.max(0, now - this.last))
    this.last = now
    // Ease into another delay. Time then runs a few percent faster or slower, and nobody sees a jump.
    const want = this.clock.delay(this.delay, now)
    if (this.lag === undefined || Math.abs(want - this.lag) > 400) this.lag = want
    else this.lag += Math.min(dt * 0.12, Math.max(-dt * 0.06, want - this.lag))
    const t = now - this.lag,
      end = this.list.at(-1)!,
      guess = this.list.length > 1 && t > end.t
    const s = guess ? this.ahead(t) : this.between(t)
    // What came in late corrects a guess. Glide there unless it is a real teleport.
    const at = s as Record<string, number>
    if (this.guessed && !guess && this.shown) {
      let far = 0
      for (const k of places)
        if (typeof at[k] === 'number' && typeof this.shown[k] === 'number')
          far += (this.error[k] = this.shown[k] - at[k]) ** 2
      if (far > 64) this.error = {}
    }
    this.guessed = guess
    let out: Record<string, unknown> | undefined
    for (const k of places) {
      if (!this.error[k]) continue
      this.error[k] *= Math.exp(-dt / 90)
      if (Math.abs(this.error[k]) < 0.002) delete this.error[k]
      else (out ??= { ...s })[k] = at[k] + this.error[k]
    }
    const shown = (out ?? s) as S
    this.shown = { ...(shown as Record<string, number>) }
    return shown
  }
  // Nothing newer yet. Keep going the same way for a moment, then slow to a stop.
  private ahead(t: number): S {
    const a = this.list.at(-2)!,
      b = this.list.at(-1)!
    const span = b.t - a.t
    if (span < 8 || span > 250) return b.s
    const most = 160,
      over = Math.min(most * 2, t - b.t),
      f = (over - (over * over) / (most * 4)) / span
    const out: Record<string, unknown> = { ...b.s }
    let far = 0
    for (const k of places) {
      const p = a.s[k],
        q = b.s[k]
      if (typeof p !== 'number' || typeof q !== 'number') continue
      far += (q - p) ** 2
      out[k] = q + (q - p) * f
    }
    return far > 9 * (span / 50) ** 2 ? b.s : (out as S)
  }
  private between(t: number): S {
    const l = this.list
    let i = l.length - 1
    while (i > 0 && l[i].t > t) i--
    const a = l[i],
      b = l[i + 1]
    if (!b || a.t > t) return a.s
    const f = (t - a.t) / (b.t - a.t || 1),
      out: Record<string, unknown> = { ...b.s }
    for (const k in out) {
      const p = a.s[k],
        q = b.s[k]
      if (typeof p !== 'number' || typeof q !== 'number') continue
      const d = this.angles.includes(k) ? Math.atan2(Math.sin(q - p), Math.cos(q - p)) : q - p
      out[k] = p + d * f
    }
    return out as S
  }
}
