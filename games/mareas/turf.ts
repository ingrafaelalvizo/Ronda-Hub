// Builds the playable island of one hole from the same data that drives the physics.
import * as T from 'three'
import { rng } from '../common/net'
import { patch } from '../common/render'
import type { Root, World } from '../common/stage'
import { Clay, canvasMap } from './clay'
import type { Zone } from './course'
import { cupRadius, floor, holes, inBox, inside, radius, railTop, type Hole, type Rail3 } from './green'
import { props, type Prop } from './props'

export type Theme = {
  grass: number
  mown: number
  fringe: number
  sand: number
  rail: number
  cap: number
  side: number
  shore: number
  tuft: number[]
  accent: number
}
export const themes: Theme[] = [
  {
    grass: 0x6fa945,
    mown: 0x86bd55,
    fringe: 0x4c8038,
    sand: 0xf3d99a,
    rail: 0xb8743c,
    cap: 0xfff1d6,
    side: 0x8a5630,
    shore: 0xeccf93,
    tuft: [0x6cbf45, 0x4fa63b, 0x8fd05a],
    accent: 0xff6a4d,
  },
  {
    grass: 0x3c8f63,
    mown: 0x49a472,
    fringe: 0x276a4b,
    sand: 0xc9b48a,
    rail: 0x6a7288,
    cap: 0xcfd6e6,
    side: 0x474d63,
    shore: 0x5b6076,
    tuft: [0x3f8a5f, 0x2f6f55, 0x5fa574],
    accent: 0xffc14d,
  },
  {
    grass: 0x2f9a78,
    mown: 0x43b088,
    fringe: 0x1c6b5c,
    sand: 0xffe3bd,
    rail: 0xf2a7b5,
    cap: 0xfff3f0,
    side: 0xb9708a,
    shore: 0xe58fa0,
    tuft: [0x35c98f, 0xff8fb0, 0xb48cff],
    accent: 0xff7fb0,
  },
]
export type Green = { group: Root; props: Prop[]; flag: Root; pearl: Root; water: { value: number } }

const segment = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => {
  const ex = bx - ax,
    ez = bz - az,
    f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
  return Math.hypot(x - ax - ex * f, z - az - ez * f)
}
const zoneDistance = (q: Zone, x: number, z: number) => {
  if (q.disc) return Math.hypot(x - q.disc[0], z - q.disc[1]) - q.disc[2]
  const [bx, bz, w, d] = q.box!,
    dx = Math.abs(x - bx) - w / 2,
    dz = Math.abs(z - bz) - d / 2
  return Math.hypot(Math.max(0, dx), Math.max(0, dz)) + Math.min(0, Math.max(dx, dz))
}
function turf(w: World, h: Hole, look: Theme, time: { value: number }) {
  const gap = 0.18,
    all = h.edge.flat(),
    x0 = Math.min(...all.map((p) => p[0])) - gap * 2,
    x1 = Math.max(...all.map((p) => p[0])) + gap * 2,
    z0 = Math.min(...all.map((p) => p[1])) - gap * 2,
    nx = Math.ceil((x1 - x0) / gap),
    nz = Math.ceil((gap * 2 - z0) / gap)
  const pos: number[] = [],
    dist: number[] = [],
    index: number[] = []
  const near = (k: Zone['k'], x: number, z: number) =>
    Math.min(9, ...h.zones.filter((q) => q.k === k).map((q) => zoneDistance(q, x, z)))
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * gap,
        z = z0 + j * gap
      let d = 9
      for (const ring of h.edge)
        for (let k = 0; k < ring.length; k++) {
          const a = ring[k],
            b = ring[(k + 1) % ring.length]
          if (Math.abs(a[0] - x) + Math.abs(a[1] - z) < d + 1.5)
            d = Math.min(d, segment(x, z, a[0], a[1], b[0], b[1]))
        }
      pos.push(x, h.height(x, z), z)
      dist.push(inside(h, x, z) ? d : -d, near('void', x, z), near('sand', x, z), near('slick', x, z))
    }
  const at = (i: number, j: number) => j * (nx + 1) + i
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const c = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)]
      if (c.every((n) => dist[n * 4] < 0 || dist[n * 4 + 1] < 0)) continue
      index.push(c[0], c[1], c[2], c[2], c[1], c[3])
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('dist', new T.Float32BufferAttribute(dist, 4))
  g.setIndex(index)
  g.computeVertexNormals()
  const disc = h.movers.find((m) => m.k === 'disc')
  const color = (n: number) => ({ value: new T.Color(n) })
  const m = new T.MeshStandardMaterial({ roughness: 0.92 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      mown: color(look.mown),
      grass: color(look.grass),
      fringe: color(look.fringe),
      sand: color(look.sand),
      cup: { value: new T.Vector3(h.x, h.z, cupRadius) },
      disc: { value: new T.Vector4(disc?.at[0] ?? 0, disc?.at[1] ?? 0, disc?.r ?? 0, disc?.speed ?? 0) },
      time,
    })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 dist; varying vec4 vDist; varying vec3 vAt;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDist = dist; vAt = position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vDist; varying vec3 vAt; uniform vec3 mown, grass, fringe, sand, cup; uniform vec4 disc; uniform float time;
        float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + 1.), f.x), f.y); }`,
      )
      .replace(
        '#include <color_fragment>',
        `float hole = length(vAt.xz - cup.xy);
        if (vDist.x < 0. || vDist.y < 0. || hole < cup.z) discard;
        float px = fwidth(vAt.x) + fwidth(vAt.z), wob = (n2(vAt.xz * 3.) - .5) * .22;
        float stripe = smoothstep(.46, .54, abs(fract(vAt.z * .42) - .5) * 2.);
        vec3 c = mix(grass, mown, stripe);
        c *= .9 + .2 * n2(vAt.xz * 1.1);
        float fine = 1. / (1. + px * 22.);
        c *= 1. + (n2(vAt.xz * vec2(26., 11.)) - .5) * .42 * fine;
        c = mix(fringe, c, smoothstep(.1, .3, min(vDist.x, vDist.y) + wob * .3));
        float bunker = smoothstep(.05, -.05, vDist.z + wob);
        vec3 s = sand * (.92 + .16 * n2(vAt.xz * 30.) * fine) * (1. - .1 * sin(vAt.x * 9. + n2(vAt.xz * 2.) * 6.) * fine);
        c = mix(c, fringe * .75, smoothstep(.16, .04, abs(vDist.z + wob)) * .7);
        c = mix(c, s, bunker);
        float slick = smoothstep(.03, -.03, vDist.w);
        vec3 glass = mix(vec3(.35, .82, .95), vec3(.75, .97, 1.), smoothstep(.7, .1, abs(fract(vAt.x * .6 + vAt.z * .3) - .5)));
        c = mix(c, glass * (.75 + .3 * n2(vAt.xz * .8)), slick);
        float spin = 0.;
        if (disc.z > 0.) {
          vec2 q = vAt.xz - disc.xy; float r = length(q);
          spin = smoothstep(disc.z + .01, disc.z - .03, r) * step(.8, hole);
          float a = atan(q.x, -q.y) + time * disc.w;
          float ray = SPIRAL > 0 ? abs(fract((a + r * 1.1) * 3. / 6.28318) - .5) * 2. : step(.5, fract(a * 6. / 6.28318));
          vec3 plank = SPIRAL > 0 ? mix(vec3(.05, .45, .55), vec3(.65, 1., .95), smoothstep(.55, .95, ray)) : mix(vec3(.62, .36, .17), vec3(.8, .53, .27), ray);
          plank *= .82 + .3 * n2(vec2(a * 14., r * 3.));
          plank = mix(plank, vec3(.98, .82, .42), smoothstep(.1, .06, abs(r - disc.z + .12)));
          c = mix(c, plank, spin);
        }
        c = mix(c, vec3(1.), smoothstep(cup.z + .07, cup.z + .05, hole) * .85);
        c *= mix(.72, 1., smoothstep(-.02, .22, vDist.x));
        diffuseColor.rgb = c;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .08, slick);')
  }
  m.defines = { ...m.defines, SPIRAL: h.name === 'Whirlpool' ? 1 : 0 }
  m.customProgramCacheKey = () => 'turf' + (h.name === 'Whirlpool')
  const mesh = new T.Mesh(g, m)
  mesh.receiveShadow = true
  return mesh
}
// Sweeps a cross-section along a chain of ground points.
function sweep(
  pts: { x: number; y: number; z: number; nx: number; nz: number }[],
  profile: [out: number, up: number, color: number][],
  closed: boolean,
) {
  const pos: number[] = [],
    tint: number[] = [],
    index: number[] = [],
    c = new T.Color(),
    n = pts.length,
    k = profile.length
  // Every face owns its vertices, which keeps the bevels crisp
  for (let f = 0; f < k - 1; f++)
    for (let i = 0; i <= (closed ? n : n - 1); i++)
      for (const e of [f, f + 1]) {
        const p = pts[i % n],
          [out, up] = profile[e]
        pos.push(p.x + p.nx * out, p.y + up, p.z + p.nz * out)
        c.setHex(profile[f + 1][2]).toArray(tint, tint.length)
      }
  for (let f = 0; f < k - 1; f++) {
    const base = f * ((closed ? n : n - 1) + 1) * 2
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = base + i * 2
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
// Ring points with outward normals, whatever the winding.
function chain(h: Hole, ring: [number, number, number?][]) {
  const n = ring.length
  let area = 0
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % n]
    area += a[0] * b[1] - b[0] * a[1]
  })
  const list = area > 0 ? ring : [...ring].reverse()
  return list.map((p, i) => {
    const a = list[(i + n - 1) % n],
      b = list[(i + 1) % n],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return { x: p[0], z: p[1], y: h.height(p[0], p[1]), nx: (b[1] - a[1]) / l, nz: -(b[0] - a[0]) / l }
  })
}
type Point = ReturnType<typeof chain>[number]
// Splits a ring into the runs that carry a rail.
function runs(h: Hole, ring: Point[], want: boolean) {
  const n = ring.length,
    open = ring.map((a, i) => {
      const b = ring[(i + 1) % n]
      return !!h.open?.some((o) => inBox(o, (a.x + b.x) / 2, (a.z + b.z) / 2))
    })
  if (open.every((v) => v === open[0])) return open[0] === want ? [] : [{ pts: ring, closed: true }]
  const start = open.findIndex((v, i) => v !== open[(i + n - 1) % n]),
    out: { pts: Point[]; closed: boolean }[] = []
  for (let i = 0; i < n;) {
    const v = open[(start + i) % n],
      pts = [ring[(start + i) % n]]
    while (i < n && open[(start + i) % n] === v) pts.push(ring[(start + ++i) % n])
    if (v !== want) out.push({ pts, closed: false })
  }
  return out
}
function arrows(h: Hole, q: Zone, color: string, time: { value: number }) {
  const [x, z, wide, deep] = q.box!,
    along = Math.abs(q.dir![0]) > Math.abs(q.dir![1]),
    g = new T.PlaneGeometry(wide, deep, Math.ceil(wide * 4), Math.ceil(deep * 4)).rotateX(-Math.PI / 2),
    p = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  const [dx, dz] = q.dir!,
    l = Math.hypot(dx, dz)
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      pz = p.getZ(i)
    p.setXYZ(i, px + x, h.height(px + x, pz + z) + 0.012, pz + z)
    // v runs with the flow, u across it
    uv.setXY(i, (px * -dz + pz * dx) / l + 0.5, (px * dx + pz * dz) / l)
  }
  g.computeVertexNormals()
  const boost = q.k === 'boost',
    map = canvasMap(128, 128, (c) => {
      c.fillStyle = boost ? '#1d3554' : along ? '#4a5470' : '#3c5a72'
      c.fillRect(0, 0, 128, 128)
      c.strokeStyle = color
      c.lineWidth = boost ? 24 : 13
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(24, 92)
      c.lineTo(64, 44)
      c.lineTo(104, 92)
      c.stroke()
    })
  map.wrapS = map.wrapT = T.RepeatWrapping
  const m = new T.MeshStandardMaterial({
    map,
    roughness: 0.6,
    emissive: boost ? 0xffffff : 0,
    emissiveMap: boost ? map : null,
    emissiveIntensity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
  const mesh = new T.Mesh(g, m)
  mesh.receiveShadow = true
  mesh.onBeforeRender = () => {
    map.offset.y = -((time.value * (boost ? 1.6 : l)) % 1)
  }
  return mesh
}
function track(w: World, g: Root, tr: Rail3, look: Theme) {
  if (tr.plan.k === 'loop') {
    const { at, r, shift } = tr.plan,
      wide = 0.46,
      list = tr.pts,
      pos: number[] = [],
      tint: number[] = [],
      index: number[] = [],
      c = new T.Color()
    // A shallow trough whose lip rises toward the loop centre
    const section: [number, number, number][] = [
      [-wide, 0.17, look.cap],
      [-wide, 0, look.accent],
      [-0.24, -0.01, look.cap],
      [0.24, -0.01, look.cap],
      [wide, 0, look.accent],
      [wide, 0.17, look.cap],
    ]
    const middle = list[0].y + r - radius
    list.forEach((p, i) => {
      const a = (i / (list.length - 1)) * Math.PI * 2,
        oy = -Math.cos(a),
        oz = -Math.sin(a)
      section.forEach(([side, lip, color]) => {
        const reach = r - lip + 0.01
        pos.push(p.x + side, middle + oy * reach, p.z + oz * (reach - r + radius))
        c.setHex(i % 12 < 6 || Math.abs(side) < 0.3 ? color : look.cap).toArray(tint, tint.length)
      })
    })
    const k = section.length
    for (let i = 0; i < list.length - 1; i++)
      for (let e = 0; e < k - 1; e++) {
        const a = i * k + e
        index.push(a, a + 1, a + k, a + k, a + 1, a + k + 1)
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: T.DoubleSide })
    patch(m, { bevel: 0, detail: 0.2 }, true)
    const mesh = new T.Mesh(geo, m)
    mesh.castShadow = mesh.receiveShadow = true
    g.add(mesh)
    const c2 = new Clay(),
      top = middle + r
    for (const s of [-1, 1]) {
      const x = at[0] + shift / 2 + s * (shift / 2 + 0.72)
      c2.rod(look.rail, x, top / 2, at[1] - 0.45, 0.07, top + 0.1)
      c2.orb(look.accent, x, top + 0.1, at[1] - 0.45, 0.22)
    }
    c2.rod(look.rail, at[0] + shift / 2, top + 0.06, at[1] - 0.45, 0.05, shift + 1.44, [0, 0, Math.PI / 2])
    c2.mesh(w, g)
    return
  }
  const cannon = tr.plan.look === 'cannon',
    path = new T.CatmullRomCurve3(
      tr.pts
        .filter((_, i) => i % 6 === 0 || i === tr.pts.length - 1)
        .map((p) => new T.Vector3(p.x, p.y + 0.03, p.z)),
    )
  const c = new Clay()
  if (cannon) {
    const a = tr.pts[Math.floor(tr.pts.length * 0.45)],
      b = tr.pts.at(-1)!,
      mid = new T.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2),
      lean = Math.atan2(b.y - a.y, -(b.z - a.z)),
      l = Math.hypot(b.y - a.y, b.z - a.z) + 0.5
    c.rod(0x2f3a4d, mid.x, mid.y, mid.z, 0.44, l, [lean - Math.PI / 2, 0, 0], 0.36, 24)
    for (const f of [-0.42, 0, 0.44])
      c.ring(
        0xe8b04a,
        mid.x,
        mid.y + Math.sin(lean) * l * f,
        mid.z - Math.cos(lean) * l * f,
        0.42 - f * 0.05,
        0.05,
        [lean, 0, 0],
      )
    c.box(look.rail, 0, 0.36, mid.z + 0.2, 1.3, 0.5, 1.7, [0, 0, 0], 0.08)
    for (const s of [-1, 1]) {
      c.rod(0x6b3f22, s * 0.72, 0.36, mid.z + 0.35, 0.42, 0.16, [0, 0, Math.PI / 2], 0.42, 20)
      c.rod(0xe8b04a, s * 0.72, 0.36, mid.z + 0.35, 0.12, 0.22, [0, 0, Math.PI / 2])
    }
  } else {
    const glass = tr.plan.look === 'glass',
      tube = new T.Mesh(
        new T.TubeGeometry(path, 70, 0.27, 16),
        new T.MeshStandardMaterial({
          color: glass ? 0xaef4ff : 0xffc98a,
          transparent: true,
          opacity: glass ? 0.3 : 0.4,
          roughness: 0.06,
          metalness: 0.1,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      )
    tube.renderOrder = 6
    g.add(tube)
    const count = Math.round(tr.length / 1.05)
    for (let i = 1; i < count; i++) {
      const f = i / count,
        p = path.getPointAt(f),
        d = path.getTangentAt(f),
        e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), d))
      c.ring(glass ? 0xffd3e4 : 0xc9763a, p.x, p.y, p.z, 0.28, 0.035, [e.x, e.y, e.z])
      if (i % 3 === 1 && p.y > 0.7) c.rod(look.rail, p.x, (p.y - 1.3) / 2, p.z, 0.05, p.y + 0.8)
    }
  }
  const mouth = tr.pts[0],
    exit = tr.pts.at(-1)!
  c.ring(look.accent, mouth.x, 0.2, mouth.z + 0.02, 0.36, 0.08)
  if (!cannon)
    c.ring(look.cap, exit.x, exit.y + 0.02, exit.z, 0.31, 0.06, [0, Math.atan2(exit.tx, exit.tz), 0])
  c.mesh(w, g, { rough: 0.4 })
}
export function buildGreen(w: World, i: number, order: number): Green {
  const h = holes[i],
    look = themes[Math.floor(i / 9)],
    deep = i >= 18,
    group = w.group(w.scene),
    time = { value: 0 },
    r = rng(i * 31 + 9)
  group.add(turf(w, h, look, time))
  const wood = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: T.DoubleSide })
  patch(wood, { bevel: 0, detail: 0.7 }, true)
  const bank = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide })
  patch(bank, { bevel: 0, detail: 0.9 }, true)
  const solid = (geo: T.BufferGeometry, m: T.Material, cast = true) => {
    const mesh = new T.Mesh(geo, m)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    group.add(mesh)
  }
  const spots: { x: number; y: number; z: number; f: number }[] = []
  for (const ring of h.edge) {
    const points = chain(h, ring)
    for (const run of runs(h, points, true)) {
      const t = railTop
      solid(
        sweep(
          run.pts,
          [
            [0, -0.12, look.rail],
            [0, t - 0.05, look.rail],
            [0.03, t, look.cap],
            [0.17, t, look.cap],
            [0.2, t - 0.05, look.cap],
            [0.2, -0.5, look.rail],
          ],
          run.closed,
        ),
        wood,
      )
      // Shore: uneven bank from the rail into the water
      const rough = run.pts.map((p) => ({ ...p, y: Math.max(p.y, 0) * 0.75 })),
        shades = [
          new T.Color(look.shore),
          new T.Color(look.shore).multiplyScalar(0.86),
          new T.Color(look.shore).multiplyScalar(0.62),
        ],
        geo = sweep(
          rough,
          [
            [0.12, 0.05, look.shore],
            [0.42, -0.02, shades[0].getHex()],
            [0.8, -0.3, shades[1].getHex()],
            [1.2, -0.72, shades[1].getHex()],
            [1.7, -1.6, shades[2].getHex()],
            [2, -3.4, shades[2].getHex()],
          ],
          run.closed,
        ),
        pos = geo.getAttribute('position')
      for (let n = 0; n < pos.count; n++) {
        const x = pos.getX(n),
          y = pos.getY(n),
          z = pos.getZ(n),
          k = y < 0.02 ? 0.22 : 0.05,
          s = Math.sin(x * 2.3 + z * 1.1) * 0.5 + Math.sin(z * 3.1 - x * 1.7) * 0.5
        pos.setXYZ(n, x + s * k, y + Math.sin(x * 4.1 + z * 2.7) * k * 0.4, z + s * k * 0.7)
      }
      geo.computeVertexNormals()
      solid(geo, bank)
      run.pts.forEach((p, n) => {
        if (n % 2 || r() > 0.8) return
        const f = 0.4 + r() * 0.6
        spots.push({
          x: p.x + p.nx * f,
          y: Math.max(p.y, 0) * 0.75 - (f > 0.45 ? (f - 0.45) * 0.72 : 0),
          z: p.z + p.nz * f,
          f,
        })
      })
    }
    // Bridge sides where the rail is missing
    if (h.open)
      for (const run of runs(h, points, false))
        if (!run.closed)
          solid(
            sweep(
              run.pts,
              [
                [0.03, 0, look.cap],
                [0.03, -0.1, look.cap],
                [0, -0.1, look.side],
                [0, -0.42, look.side],
              ],
              false,
            ),
            wood,
          )
  }
  // Pool walls
  for (const q of h.zones) {
    if (q.k !== 'void') continue
    const [x, z, wide, long] = q.box!,
      n = 14,
      ring: [number, number][] = []
    const corner = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    corner.forEach(([a, b], k) => {
      const [c, d] = corner[(k + 1) % 4]
      for (let e = 0; e < n; e++)
        ring.push([x + ((a + ((c - a) * e) / n) * wide) / 2, z + ((b + ((d - b) * e) / n) * long) / 2])
    })
    let run: Point[] = []
    const flush = () => {
      if (run.length > 1)
        solid(
          sweep(
            run,
            [
              [0.02, 0.02, look.cap],
              [-0.1, 0.02, look.cap],
              [-0.1, -0.06, look.cap],
              [-0.04, -0.06, look.side],
              [-0.04, -0.95, look.side],
            ],
            false,
          ),
          wood,
        )
      run = []
    }
    const list = chain(h, ring)
    for (const p of [...list, list[0]]) {
      if (inside(h, p.x + p.nx * 0.12, p.z + p.nz * 0.12))
        run.push({ ...p, y: h.height(p.x + p.nx * 0.05, p.z + p.nz * 0.05) })
      else flush()
    }
    flush()
  }
  for (const q of h.zones)
    if (q.k === 'boost' || q.k === 'belt')
      group.add(arrows(h, q, q.k === 'boost' ? '#ffd84a' : '#e9f6ff', time))
  for (const tr of h.tracks) track(w, group, tr, look)
  // Cup, flag and pearl
  const cup = new Clay()
  cup.add(
    new T.CylinderGeometry(cupRadius, cupRadius, 0.6, 32, 1, true).scale(-1, 1, 1),
    0xd8dde6,
    h.x,
    h.y - 0.3,
    h.z,
  )
  cup.add(new T.CircleGeometry(cupRadius, 32), 0x39424f, h.x, h.y - 0.58, h.z, [-Math.PI / 2])
  cup.add(new T.TorusGeometry(cupRadius + 0.02, 0.022, 8, 36), 0xffffff, h.x, h.y + 0.004, h.z, [Math.PI / 2])
  cup.mesh(w, group, { rough: 0.5 })
  const flag = w.group(group, h.x, h.y - 0.5, h.z)
  new Clay().rod(0xfffaf0, 0, 1.5, 0, 0.035, 3).orb(0xffce4f, 0, 3.05, 0, 0.14).mesh(w, flag, { rough: 0.4 })
  const cloth = new T.Mesh(
    new T.PlaneGeometry(1.25, 0.8, 14, 4).translate(0.64, 0, 0),
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      roughness: 0.8,
      map: canvasMap(200, 128, (c) => {
        c.fillStyle = '#' + look.accent.toString(16).padStart(6, '0')
        c.fillRect(0, 0, 200, 128)
        c.fillStyle = '#fff'
        c.font = "800 92px 'Outfit Variable', sans-serif"
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(String(order + 1), 100, 70)
      }),
    }),
  )
  cloth.position.y = 2.55
  cloth.castShadow = true
  cloth.name = 'cloth'
  flag.add(cloth)
  const pearl = w.group(group, h.pearl.x, h.height(h.pearl.x, h.pearl.z), h.pearl.z)
  new Clay()
    .orb(0xffb7a8, 0, 0.05, 0, 0.5, 0.12, 0.42)
    .orb(0xff9a90, 0, 0.2, -0.19, 0.5, 0.42, 0.1, [-0.5])
    .mesh(w, pearl, { rough: 0.5 })
  new Clay().orb(0xfff3f8, 0, 0.21, 0.02, 0.2).mesh(w, pearl, { glow: 0.5, rough: 0.1 })
  // Shoreline dressing in one batch per kind
  const tuft = new T.InstancedMesh(
      tuftGeometry(),
      patch(
        new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide }),
        { bevel: 0, sway: 0.07, detail: 0 },
        false,
      ) as T.MeshStandardMaterial,
      spots.length,
    ),
    m4 = new T.Matrix4(),
    tint = new T.Color(),
    extra = new Clay()
  let blades = 0
  for (const s of spots) {
    if (inside(h, s.x, s.z)) continue
    const kind = r()
    if (kind < 0.6) {
      const k = 0.3 + r() * 0.34
      m4.compose(
        new T.Vector3(s.x, s.y + k * 0.42, s.z),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r() * 6),
        new T.Vector3(k, k, k),
      )
      tuft.setMatrixAt(blades, m4)
      tuft.setColorAt(blades++, tint.setHex(look.tuft[Math.floor(r() * 3)]))
    } else if (kind < 0.78) {
      const k = 0.2 + r() * 0.4
      extra.add(
        new T.IcosahedronGeometry(k, 1),
        deep ? [0xc56f8f, 0x8b6fc0, 0xffa98c][Math.floor(r() * 3)] : look === themes[1] ? 0x4c5268 : 0xb9ab96,
        s.x,
        s.y,
        s.z,
        [r() * 3, r() * 3, 0],
        [1, 0.7, 0.9],
      )
    } else if (kind < 0.86) star(extra, s.x, s.y + 0.05, s.z, deep ? 0xffc34d : 0xff8552, r() * 6)
    else if (!deep)
      for (let k = 0; k < 3; k++)
        extra.orb(
          [0xffffff, 0xffd84f, 0xff8fae][Math.floor(r() * 3)],
          s.x + r() * 0.4 - 0.2,
          s.y + 0.22 + r() * 0.12,
          s.z + r() * 0.4 - 0.2,
          0.1,
          0.07,
          0.1,
          undefined,
          8,
        )
  }
  tuft.count = blades
  tuft.receiveShadow = true
  group.add(tuft)
  extra.rod(look.cap, 0, -0.01, -1.7, 0.42, 0.03, undefined, 0.42, 28)
  extra.mesh(w, group, { rough: 0.85 })
  return { group, props: props(w, group, i, look), flag, pearl, water: time }
}
function star(c: Clay, x: number, y: number, z: number, color: number, turn: number) {
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * Math.PI * 2
    c.orb(color, x + Math.cos(a) * 0.1, y, z + Math.sin(a) * 0.1, 0.24, 0.07, 0.1, [0, -a, 0], 8)
  }
}
function tuftGeometry() {
  const pos: number[] = []
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      x = Math.cos(a) * 0.2,
      z = Math.sin(a) * 0.2,
      l = 0.6 + ((i * 7) % 5) * 0.09,
      sx = Math.sin(a) * 0.09,
      sz = -Math.cos(a) * 0.09
    const root = [
        [x - sx, -0.5, z - sz],
        [x + sx, -0.5, z + sz],
      ],
      mid = [
        [x * 1.5 - sx * 0.7, -0.5 + l * 0.6, z * 1.5 - sz * 0.7],
        [x * 1.5 + sx * 0.7, -0.5 + l * 0.6, z * 1.5 + sz * 0.7],
      ],
      tip = [x * 2.5, -0.5 + l, z * 2.5]
    pos.push(
      ...root[0],
      ...root[1],
      ...mid[0],
      ...mid[0],
      ...root[1],
      ...mid[1],
      ...mid[0],
      ...mid[1],
      ...tip,
    )
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  // Upward normals light the blades like the ground beneath them
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  )
  return g
}
// Ground height for feet, or the sea when there is nothing to stand on.
export const ground = (h: Hole, x: number, z: number, t: number) =>
  floor(h, x, z, t) ? h.height(x, z) : undefined
