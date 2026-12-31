// Responsive online movement. The client runs the same step function as the server for its own actor,
// then replays unconfirmed inputs whenever an authoritative state arrives.
//
// Server: keep `ack` (the highest input sequence applied) next to each actor and send both.
// Client: const p = new Predictor(step, clone); each fixed tick call p.push(input) and send {seq, ...input}.
//         On a new snapshot call p.confirm(serverActor, ack). Draw p.view().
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
// Timeline for remote actors. Renders slightly in the past so motion stays smooth under jitter.
export class Timeline<S extends Record<string, unknown>> {
  private list: { t: number; s: S }[] = []
  constructor(
    readonly delay = 90, // milliseconds
    private angles: string[] = ['a', 'yaw', 'heading', 'pitch', 'roll', 'dir'],
  ) {}
  push(s: S, t = performance.now()) {
    this.list.push({ t, s })
    if (this.list.length > 40) this.list.shift()
  }
  at(now = performance.now()): S | undefined {
    const t = now - this.delay,
      l = this.list
    if (!l.length) return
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
