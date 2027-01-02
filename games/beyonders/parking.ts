// The ships of players on the pads of a hangar. Each one is posed once and then drawn as a still mesh with its light
// baked in, so a full hangar costs about as much as an empty one.
import * as T from 'three'
import { patterns, type Deck, type Fit, type HullId, type Paint } from './data'
import { pack, shared, skin, type Skin } from './deckskin'
import { padClass, type Theme } from './decks'
import { styleOf, type Bulb } from './deckshell'
import { slot } from './matter'
import { ShipModel } from './ship'
import type { BayView } from './wire'

const defaults: Paint = {
  base: 0xa9a79c,
  second: 0x5a6068,
  accent: 0xb5672c,
  glow: 0x7cc4ff,
  pattern: 'plain',
  wear: 0.5,
  decal: 0,
}
type Posed = { g: T.BufferGeometry; rest: number; half: T.Vector3; low: number; engines: T.Vector3[] }
const posed = new Map<string, Posed>()
const codes: Paint = {
  ...defaults,
  base: slot(1, 1),
  second: slot(2, 1),
  accent: slot(3, 1),
  glow: slot(4, 1),
}

// The mesh of a hull as it stands: gear out or folded, broken parts gone. Its colors stay palette codes.
function pose(hull: HullId, lite: boolean, lost: number, landed: boolean, decal: number): Posed {
  const key = [hull, lite, lost, landed, decal].join()
  let out = posed.get(key)
  if (out) return out
  const m = new ShipModel(hull, { ...codes, decal }, { lite })
  m.update({ thr: 0, boost: 0, hurt: 0, lost, combat: false, landed, shieldHit: 0 }, 9, 0)
  m.root.updateMatrixWorld(true)
  const P: number[] = [],
    N: number[] = [],
    C: number[] = [],
    S: number[] = [],
    I: number[] = [],
    v = new T.Vector3(),
    at = new T.Matrix4(),
    n3 = new T.Matrix3()
  m.root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.geometry.getAttribute('surf')) return
    const g = o.geometry as T.BufferGeometry,
      p = g.getAttribute('position').array,
      n = g.getAttribute('normal').array,
      c = g.getAttribute('color').array,
      s = g.getAttribute('surf').array,
      from = P.length / 3,
      bones = o instanceof T.SkinnedMesh ? o.skeleton : undefined,
      which = bones && g.getAttribute('skinIndex').array,
      mats = bones?.bones.map((b, i) =>
        new T.Matrix4().multiplyMatrices(b.matrixWorld, bones.boneInverses[i]),
      ) ?? [o.matrixWorld.clone()],
      turns = mats.map((m) => new T.Matrix3().setFromMatrix4(m)),
      gone = mats.map((m) => m.getMaxScaleOnAxis() < 0.01)
    for (let i = 0, j = 0; i < p.length; i += 3, j += 4) {
      const b = which ? which[j] : 0
      v.fromArray(p, i).applyMatrix4(at.copy(mats[b]))
      P.push(v.x, v.y, v.z)
      v.fromArray(n, i).applyMatrix3(n3.copy(turns[b])).normalize()
      N.push(v.x, v.y, v.z)
      C.push(c[i], c[i + 1], c[i + 2])
      S.push(s[i], s[i + 1], s[i + 2])
    }
    const order = g.index?.array ?? Array.from({ length: p.length / 3 }, (_, i) => i)
    for (let i = 0; i < order.length; i += 3)
      if (!gone[which ? which[order[i] * 4] : 0])
        I.push(from + order[i], from + order[i + 1], from + order[i + 2])
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
  g.setAttribute('surf', new T.Float32BufferAttribute(S, 3))
  g.setIndex(I)
  // Centred on the pad.
  g.computeBoundingBox()
  const b = g.boundingBox!,
    cx = (b.min.x + b.max.x) / 2,
    cz = (b.min.z + b.max.z) / 2
  g.translate(-cx, 0, -cz)
  const tail = m.engines.map((e) => m.root.children[0].localToWorld(e.clone()).add(v.set(-cx, 0, -cz)))
  out = { g, rest: m.rest, half: b.getSize(new T.Vector3()).multiplyScalar(0.5), low: b.min.y, engines: tail }
  m.dispose()
  if (posed.size > 24) posed.delete(posed.keys().next().value!)
  posed.set(key, out)
  return out
}
type Berth = {
  n: number
  at: T.Group
  v?: BayView
  key: string
  fit?: Fit
  skin?: Skin
  mesh?: T.Mesh
  full: boolean
  shade: T.Mesh
  plate?: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
  label: string
  zone: number
  centre: T.Vector3
  half: T.Vector3
}
const plane = new T.PlaneGeometry(1, 1)
let blob: T.ShaderMaterial | undefined
// Soft darkness under a ship.
const shadow = () =>
  (blob ??= new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    vertexShader: `varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 u; void main(){ vec2 q = max(abs(u) - .35, 0.) / .65; gl_FragColor = vec4(0., 0., 0., .72 * smoothstep(1., 0., length(q))); }`,
  }))

export class Parking {
  private berths: Berth[]
  private air
  private uniforms: ReturnType<typeof shared>
  private steam: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private arrow: T.Mesh
  private own = -1
  private zones = new Set<number>()
  constructor(
    private root: T.Object3D,
    private deck: Deck,
    private bulbs: Bulb[],
    base: ReturnType<typeof shared>,
    theme: Theme,
  ) {
    this.uniforms = base
    const st = styleOf(theme, 'hangar')
    this.air = { haze: st.haze, thick: st.thick, wear: 0.4, panels: 1.2 }
    this.berths = deck.pads!.map((p, n) => {
      const at = new T.Group()
      at.position.set(p.x, 0, p.z)
      at.rotation.y = p.yaw
      at.visible = false
      root.add(at)
      const shade = new T.Mesh(plane, shadow())
      shade.rotation.x = -Math.PI / 2
      shade.renderOrder = 1
      at.add(shade)
      const zone = deck.zones.findIndex(
        (z) => z.w !== undefined && Math.abs(p.x - z.x) < z.w / 2 && Math.abs(p.z - z.z) < z.d! / 2,
      )
      return {
        n,
        at,
        key: '',
        full: false,
        shade,
        label: '',
        zone,
        centre: new T.Vector3(),
        half: new T.Vector3(1, 1, 1),
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(144 * 3), 3))
    g.setAttribute(
      'seed',
      new T.Float32BufferAttribute(
        new Float32Array(144).map((_, i) => (i * 0.618) % 1),
        1,
      ),
    )
    g.setDrawRange(0, 0)
    this.steam = new T.Points(
      g,
      new T.ShaderMaterial({
        uniforms: { time: base.time, tint: { value: new T.Color(st.lamp) } },
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float seed; uniform float time; varying float a;
          void main(){ float f = fract(time * .22 + seed * 5.); vec3 p = position + vec3(sin(seed * 40.) * f * 1.6, f * 2.6 + .1, cos(seed * 40.) * f * 1.6);
            a = smoothstep(0., .15, f) * (1. - f) * .16 * step(.45, fract(seed * 7.7 + floor(time * .07) * .37)); vec4 v = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * v; gl_PointSize = a > 0. ? min(220., (.7 + f * 2.4) * projectionMatrix[1][1] * 540. / -v.z) : 0.; }`,
        fragmentShader: `uniform vec3 tint; varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(tint * .55, a * smoothstep(1., 0., d)); }`,
      }),
    )
    this.steam.frustumCulled = false
    this.steam.renderOrder = 6
    root.add(this.steam)
    // Turning marker over the viewer's own ship.
    const s = new T.Shape([
      new T.Vector2(0, -0.9),
      new T.Vector2(0.8, 0.1),
      new T.Vector2(0.3, 0.1),
      new T.Vector2(0.3, 0.9),
      new T.Vector2(-0.3, 0.9),
      new T.Vector2(-0.3, 0.1),
      new T.Vector2(-0.8, 0.1),
    ])
    this.arrow = new T.Mesh(
      new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }),
      new T.MeshBasicMaterial({ color: new T.Color(0x58c8ff).multiplyScalar(1.5) }),
    )
    this.arrow.visible = false
    root.add(this.arrow)
  }
  set(bays: BayView[], fitOf: (id: string) => Fit | undefined, mine?: string) {
    this.own = -1
    for (const b of this.berths) {
      let v: BayView | undefined
      for (let i = 0; i < bays.length; i++) if (bays[i].pad === b.n) v = bays[i]
      if (!v) {
        if (b.v) this.clear(b)
        continue
      }
      if (mine && v.i === mine) this.own = b.n
      b.v = v
      b.fit = fitOf(v.i) ?? b.fit
      if (b.skin) b.skin.uniforms.hurt.value = Math.max(0, Math.min(1, 1 - v.h))
    }
  }
  see(sees: (zone: number) => boolean) {
    this.zones.clear()
    for (const b of this.berths) if (sees(b.zone)) this.zones.add(b.zone)
  }
  update(dt: number, t: number, eye: T.Vector3) {
    let built = false,
      any = false
    for (const b of this.berths) {
      const { v } = b
      if (!v) continue
      const near = this.zones.has(b.zone)
      b.at.visible = near
      if (b.plate) b.plate.visible = near
      if (!near) continue
      any = true
      const pad = this.deck.pads![b.n],
        kind = padClass(pad.r),
        d = Math.hypot(eye.x - pad.x, eye.z - pad.z),
        limit = { small: 26, medium: 44, large: 64 }[kind],
        full = b.full ? d < limit + 8 : d < limit,
        paint = b.fit?.paint ?? defaults,
        key = v.k + v.l + v.u + v.who + JSON.stringify(paint)
      if (built || (b.key === key && b.full === full)) continue
      // One hull per frame. A light copy stands in until the full one is ready.
      built = true
      this.build(b, v, paint, b.mesh && b.key === key ? full : false, kind)
      b.key = key
    }
    this.steam.visible = any
    const o = this.own < 0 ? undefined : this.berths[this.own]
    this.arrow.visible = !!o?.mesh && this.zones.has(o.zone)
    if (o && this.arrow.visible) {
      const high = Math.min(o.centre.y + o.half.y * 2 + 2.4, 27)
      this.arrow.position.set(o.at.position.x, high + Math.sin(t * 2) * 0.3, o.at.position.z)
      this.arrow.rotation.y = t * 1.4
    }
  }
  private build(b: Berth, v: BayView, paint: Paint, full: boolean, kind: 'small' | 'medium' | 'large') {
    const pad = this.deck.pads![b.n],
      p = pose(v.k, !full, v.l, kind !== 'large', full ? paint.decal : 0),
      // Big ships hang on clamps with their gear folded, the rest stand on a plinth.
      y = kind === 'large' ? 3.3 - p.low : p.rest + (kind === 'medium' ? 0.5 : 0.4),
      g = pack(p.g, light(p.g, pad, y, this.bulbs))
    g.boundingSphere = new T.Sphere(new T.Vector3(), p.half.length() * 1.2)
    b.mesh?.geometry.dispose()
    if (!b.skin)
      b.skin = skin(
        { ...this.uniforms, slots: { value: [0, 0, 0, 0].map(() => new T.Color()) }, hurt: { value: 0 } },
        this.air,
        {
          ship: { pattern: 0, scale: 4 },
        },
      )
    const u = b.skin.uniforms
    ;[paint.base, paint.second, paint.accent, paint.glow].forEach((c, i) => u.slots.value[i].setHex(c))
    u.pattern.value = patterns.indexOf(paint.pattern)
    u.scale.value = { small: 3, medium: 6, large: 12 }[kind]
    u.wear.value = paint.wear
    u.hurt.value = Math.max(0, Math.min(1, 1 - v.h))
    if (!b.mesh) b.at.add((b.mesh = new T.Mesh(g, b.skin)))
    else b.mesh.geometry = g
    b.mesh.position.y = y
    b.full = full
    b.half.copy(p.half)
    b.centre.set(0, kind === 'large' ? 3.3 : 0.5, 0)
    b.shade.position.y = kind === 'large' ? 0.03 : kind === 'medium' ? 0.53 : 0.43
    b.shade.scale.set(p.half.x * 2.1, p.half.z * 2.1, 1)
    this.label(b, v, pad)
    this.puffs()
    b.at.userData.engines = p.engines
  }
  // Name of the ship and its owner on a post beside the stairs.
  private label(b: Berth, v: BayView, pad: NonNullable<Deck['pads']>[0]) {
    const text = v.u + '\n' + v.who
    if (b.label === text) return
    b.label = text
    if (!b.plate) {
      const c = document.createElement('canvas')
      c.width = 512
      c.height = 160
      const map = new T.CanvasTexture(c)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 4
      b.plate = new T.Mesh(
        plane,
        new T.MeshBasicMaterial({
          map,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
        }),
      )
      b.plate.renderOrder = 5
      b.plate.scale.set(3, 0.94, 1)
      this.root.add(b.plate)
    }
    const { map } = b.plate.material,
      c = map!.image as HTMLCanvasElement,
      g = c.getContext('2d')!
    g.clearRect(0, 0, 512, 160)
    g.fillStyle = 'rgba(40,110,170,.28)'
    g.fillRect(0, 0, 512, 160)
    g.fillStyle = '#7fd0ff'
    g.fillRect(0, 0, 512, 6)
    g.fillRect(0, 154, 512, 6)
    g.textBaseline = 'middle'
    g.font = '700 66px "Barlow Condensed", "Bahnschrift", "Arial Narrow", sans-serif'
    g.fillStyle = '#f2fbff'
    g.fillText(v.u.toUpperCase().slice(0, 22), 24, 62, 464)
    g.font = '600 36px "Barlow Condensed", "Bahnschrift", "Arial Narrow", sans-serif'
    g.fillStyle = '#8fd4ff'
    g.fillText(v.who.slice(0, 28), 24, 118, 464)
    map!.needsUpdate = true
    // Beside the stairs, turned toward whoever walks up.
    const away = Math.atan2(pad.board.x - pad.x, pad.board.z - pad.z)
    b.plate.position.set(pad.board.x + Math.cos(away) * 1.9, 2.15, pad.board.z - Math.sin(away) * 1.9)
    b.plate.rotation.y = away
  }
  private puffs() {
    const A = this.steam.geometry.getAttribute('position') as T.BufferAttribute
    let n = 0
    for (const b of this.berths)
      if (b.v && b.mesh)
        for (let i = 0; i < 12; i++) {
          const s = i % 2 ? 1 : -1,
            x = s * Math.min(b.half.x * 0.5, 6),
            z = (((i >> 1) % 3) - 1) * b.half.z * 0.55,
            c = Math.cos(b.at.rotation.y),
            k = Math.sin(b.at.rotation.y)
          A.setXYZ(n++, b.at.position.x + x * c + z * k, 0.3, b.at.position.z - x * k + z * c)
        }
    A.needsUpdate = true
    this.steam.geometry.setDrawRange(0, n)
  }
  private clear(b: Berth) {
    b.mesh?.geometry.dispose()
    b.mesh?.removeFromParent()
    b.skin?.dispose()
    b.plate?.material.map?.dispose()
    b.plate?.material.dispose()
    b.plate?.removeFromParent()
    b.v = b.fit = b.mesh = b.skin = b.plate = undefined
    b.key = b.label = ''
    b.full = b.at.visible = false
    this.puffs()
  }
  dispose() {
    for (const b of this.berths) this.clear(b)
    this.steam.geometry.dispose()
    this.steam.material.dispose()
    this.arrow.geometry.dispose()
    ;(this.arrow.material as T.Material).dispose()
  }
}
// Hangar lamps on a hull, without walls in between. Downward faces get what the floor throws back.
function light(g: T.BufferGeometry, pad: { x: number; z: number; yaw: number }, y: number, bulbs: Bulb[]) {
  const P = g.getAttribute('position').array,
    N = g.getAttribute('normal').array,
    out = new Float32Array((P.length / 3) * 4),
    c = Math.cos(pad.yaw),
    s = Math.sin(pad.yaw),
    near = bulbs.filter((b) => b.y > 3 && Math.hypot(b.x - pad.x, b.z - pad.z) < b.range + 12),
    hues = near.map((b) => new T.Color(b.color)),
    sum = new T.Color(0, 0, 0)
  for (const [i, b] of near.entries()) sum.add(hues[i].clone().multiplyScalar(b.power / near.length))
  for (let i = 0, j = 0; i < P.length; i += 3, j += 4) {
    const px = pad.x + P[i] * c + P[i + 2] * s,
      py = y + P[i + 1],
      pz = pad.z - P[i] * s + P[i + 2] * c,
      nx = N[i] * c + N[i + 2] * s,
      ny = N[i + 1],
      nz = -N[i] * s + N[i + 2] * c,
      low = Math.min(1, 0.35 + py / 9),
      base = (0.13 + 0.1 * ny) * (ny < 0 ? low : 1)
    let r = sum.r * base,
      q = sum.g * base,
      b = sum.b * base
    for (let k = 0; k < near.length; k++) {
      const L = near[k],
        dx = L.x - px,
        dy = L.y - py,
        dz = L.z - pz,
        l = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (l > L.range) continue
      const f = ((nx * dx + ny * dy + nz * dz) / (l + 0.05)) * 0.85 + 0.15
      if (f <= 0) continue
      const w = 1 - l / L.range,
        v = L.power * f * w * w * 2.1
      r += hues[k].r * v
      q += hues[k].g * v
      b += hues[k].b * v
    }
    out[j] = r
    out[j + 1] = q
    out[j + 2] = b
    out[j + 3] = 1
  }
  return out
}
