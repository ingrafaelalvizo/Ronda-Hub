import * as T from 'three'
import type { MapData } from './shared'
import { LIMIT } from './shared'

const ink = 0x162039,
  steel = 0x394566,
  ivory = 0xfff3cb,
  saffron = 0xffb320,
  red = 0xe34326,
  teal = 0x139b99,
  trim = 0xac432e
const pale = [0xffd276, 0xf68954, 0xffefd0, 0x73ddcc, 0xffad91]
const roof = [0xd45935, 0xe66539, 0xc54934, 0xe98752]
const shapes = {
  box: new T.BoxGeometry(),
  ball: new T.IcosahedronGeometry(0.5, 1),
  rock: new T.IcosahedronGeometry(0.5, 0),
  barrel: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new T.CylinderGeometry(0.12, 0.5, 1, 8),
}
const colors = new Map<number, T.Color>()
const material = () => new T.MeshBasicMaterial({ vertexColors: true })
const light = new T.Vector3(-0.55, 0.8, 0.6).normalize()
const dir = new T.Vector3(),
  p = new T.Vector3(),
  q = new T.Quaternion(),
  axis = new T.Vector3(0, 1, 0)
/** Bake stepped lighting to a single indexed vertex batch per rigid part. */
class Batch {
  pos: number[] = []
  rgb: number[] = []
  idx: number[] = []
  shape(
    geo: keyof typeof shapes,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotation: T.Quaternion | number = 0,
    rx = 0,
    rz = 0,
  ) {
    const g = shapes[geo]
    const { position, normal } = g.attributes
    const rot = typeof rotation === 'number' ? q.setFromEuler(new T.Euler(rx, rotation, rz, 'YXZ')) : rotation
    const base = this.pos.length / 3
    let c = colors.get(color)
    if (!c) {
      c = new T.Color(color)
      colors.set(color, c)
    }
    for (let i = 0; i < position.count; i++) {
      p.set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d).applyQuaternion(rot)
      dir.fromBufferAttribute(normal, i).applyQuaternion(rot)
      const sun = dir.dot(light),
        t = sun > 0.58 ? 1 : sun > 0 ? 0.86 : sun > -0.5 ? 0.62 : 0.43
      const ao = 1 - Math.max(0, -position.getY(i)) * 0.14
      this.pos.push(x + p.x, y + p.y, z + p.z)
      this.rgb.push(
        c.r * t * ao,
        c.g * (t * 0.88 + 0.12) * ao,
        c.b * (t * 0.61 + 0.39) * ao + 0.013 * (1 - t),
      )
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i))
    else for (let i = 0; i < position.count; i++) this.idx.push(base + i)
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
    this.shape('box', c, x, y, z, w, h, d, ry, rx, rz)
  }
  ball(c: number, x: number, y: number, z: number, w: number, h = w, d = w) {
    this.shape('ball', c, x, y, z, w, h, d)
  }
  tube(c: number, x: number, y: number, z: number, r: number, h: number, rx = 0) {
    this.shape('barrel', c, x, y, z, r, h, r, 0, rx)
  }
  rod(
    c: number,
    x: number,
    y: number,
    z: number,
    ex: number,
    ey: number,
    ez: number,
    w: number,
    round = false,
  ) {
    const diff = new T.Vector3(ex - x, ey - y, ez - z)
    const l = diff.length()
    this.shape(
      round ? 'barrel' : 'box',
      c,
      (x + ex) / 2,
      (y + ey) / 2,
      (z + ez) / 2,
      w,
      l,
      w,
      q.setFromUnitVectors(axis, diff.normalize()),
    )
  }
  mesh(parent: T.Object3D) {
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    geom.setIndex(this.idx)
    const mesh = new T.Mesh(geom, material())
    parent.add(mesh)
    return mesh
  }
}
function palette(
  b: Batch,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  i: number,
  night: boolean,
) {
  // Roof coping, plaster courses, glazed terraces.
  b.box(c, x, y - h * 0.5, z, w, h, d)
  b.box(trim, x, y - 0.42, z, w + 0.18, 0.38, d + 0.18)
  b.box(ivory, x, y - 0.28, z, w + 0.38, 0.22, d + 0.38)
  b.box(roof[i % 4], x, y - 0.1, z, w + 0.16, 0.21, d + 0.16)
  // Inlaid terrace pattern.
  for (let j = 0; j < Math.floor(w); j++) b.box(0xab412e, x - w / 2 + j, y + 0.011, z, 0.038, 0.015, d)
  for (let j = 0; j < Math.floor(d); j++) b.box(0xab412e, x, y + 0.012, z - d / 2 + j, w, 0.015, 0.032)
  const outer = Math.max(Math.abs(x), Math.abs(z)) > 33
  if (outer && h > 12) {
    b.box(0xa75334, x, y - 5.8, z, w + 0.21, 0.15, d + 0.21)
    b.box(ivory, x, y - 6.1, z, w + 0.42, 0.31, d + 0.42)
    for (let level = 8; level < y; level += 3.8) {
      b.box(i % 2 ? 0x276084 : 0x3c4969, x, y - level, z, w + 0.04, 1.69, d + 0.04)
      for (const side of [-1, 1]) {
        for (let col = 1; col < w; col += 3)
          b.box(c, x + col - w / 2, y - level, z + (side * d) / 2, 0.65, 1.74, 0.12)
        for (let col = 1; col < d; col += 3)
          b.box(c, x + (side * w) / 2, y - level, z + col - d / 2, 0.12, 1.74, 0.65)
      }
    }
  }
  for (let s = 0; s < 4; s++) {
    const wid = s % 2 ? d : w,
      a = (s * Math.PI) / 2
    const wall = (
      color: number,
      t: number,
      u: number,
      f: number,
      width: number,
      height: number,
      depth: number,
    ) => {
      const edge = f + 0.5 * (s % 2 ? w : d)
      b.box(
        color,
        x + t * Math.cos(a) + edge * Math.sin(a),
        y + u,
        z - t * Math.sin(a) + edge * Math.cos(a),
        width,
        height,
        depth,
        a,
      )
    }
    wall(0x873848, 0, -0.7, 0.016, wid, 0.13, 0.08)
    wall(ivory, 0, -0.87, 0.045, wid, 0.09, 0.1)
    wall(ivory, 0, 0.02, -0.7, wid, 0.025, 0.095)
    for (let k = 0; k < Math.floor(wid / 3); k++) {
      const t = ((k + 0.5) * wid) / Math.floor(wid / 3) - wid / 2
      for (let j = 0; j < (outer ? 1 : 2); j++) {
        const upper = j * 3.1
        if (upper + 3.5 > h || y - upper < 0) continue
        const u = -2.3 - upper,
          shade = (j + k + i) % 3 === 0 ? 0x007985 : 0x235080
        wall(ivory, t, u, 0.03, 1.5, 2.16, 0.12)
        wall(ink, t, u, 0.09, 1.2, 1.94, 0.09)
        const lit = night && (k * 7 + i * 3 + j + s) % 5 < 2
        wall(lit ? 0xffbb56 : steel, t, u - 0.3, 0.14, 0.97, 1.23, 0.03)
        wall(0x202643, t, u - 0.05, 0.17, 1.16, 0.11, 0.05)
        wall(0x202643, t, u, 0.17, 0.07, 1.88, 0.05)
        wall(shade, t - 0.82, u, 0.15, 0.48, 1.87, 0.16)
        wall(shade, t + 0.82, u, 0.15, 0.48, 1.87, 0.16)
        wall(ivory, t, u - 1.06, 0.22, 1.72, 0.16, 0.41)
        if (j === 0 && (k + s + i) % 3 === 1) {
          wall(i % 2 ? 0xea4343 : teal, t, u + 1, 0.45, 1.97, 0.105, 0.98)
          for (let l = -2; l <= 2; l++) wall(ivory, t + l * 0.39, u + 1.06, 0.45, 0.18, 0.025, 0.97)
          wall(trim, t, u + 0.88, 0.92, 1.98, 0.18, 0.07)
        }
        if ((k + i * 3 + s + j) % 5 === 0) {
          wall(trim, t, u - 0.94, 0.32, 1.2, 0.3, 0.45)
          wall(0x428867, t, u - 0.62, 0.31, 1.26, 0.32, 0.46)
          wall(red, t - 0.25, u - 0.44, 0.35, 0.48, 0.24, 0.31)
        }
      }
    }
    for (const end of [-1, 1]) wall(ivory, end * (wid / 2 - 0.22), -h * 0.5 - 0.5, 0.025, 0.32, h - 1, 0.08)
  }
}
function cablecar() {
  const b = new Batch()
  b.box(red, 0, 0, 0, 4, 2.4, 2.2)
  b.box(ivory, 0, 0.4, 0, 4.1, 1.48, 2.3)
  for (const s of [-1, 1]) {
    for (let i = -1; i <= 1; i++) b.box(0x155477, 1.3 * i, 0.43, s * 1.16, 1.12, 1.09, 0.08)
    b.box(ink, s * 2.06, 0.45, 0, 0.08, 1.15, 1.83)
    b.ball(saffron, s * 2.02, -0.74, 0, 0.42)
    b.rod(ink, s * 1.55, 1.2, 0, 0, 2.95, 0, 0.13)
  }
  b.box(steel, 0, 1.22, 0, 4.3, 0.24, 2.45)
  b.box(ink, 0, -1.18, 0, 4.13, 0.28, 2.24)
  b.box(ink, 0, 3, 0, 1.4, 0.24, 0.31)
  return b
}
function kite(parent: T.Object3D, c: number, x: number, y: number, z: number, sz: number) {
  const b = new Batch()
  b.box(c, 0, 0, 0, 3.4, 3.4, 0.04, 0, 0, Math.PI / 4)
  b.box(ivory, 0, 0, 0.04, 1.62, 1.62, 0.06, 0, 0, Math.PI / 4)
  b.box(ink, 0, 0, 0.1, 0.07, 4.92, 0.1)
  b.box(ink, 0, 0, 0.1, 4.92, 0.07, 0.1)
  for (let j = 0; j < 10; j++) {
    const a = j * 0.58
    b.rod(ivory, Math.sin(a), -2.4 - 0.71 * j, 0, Math.sin(a + 0.58), -3.11 - 0.71 * j, 0, 0.055)
    if (j % 2 === 1)
      b.box(j % 3 ? c : ivory, Math.sin(a), -2.4 - 0.71 * j, 0, 0.66, 0.33, 0.06, 0, 0, Math.cos(a) * 0.75)
  }
  const m = b.mesh(parent)
  m.position.set(x, y, z)
  m.scale.set(sz, sz * 1.32, sz)
  return m
}
/** Orthographic shadow atlas for the static architecture. XZ encodes a sun ray,
 *  R the highest blocker along it. No shadow pass in the render loop. */
function paintShadows(mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>, map: MapData) {
  const n = 1920,
    unit = 400 / n,
    data = new Uint8Array(n * n)
  for (const b of map.solids) {
    for (let y = b.y + b.h / 2; y >= Math.max(-4, b.y - b.h / 2); y -= unit) {
      const sx = b.x + y * 0.59,
        sz = b.z - y * 0.41
      const left = Math.floor(n / 2 + (sx - b.w / 2) / unit),
        right = Math.ceil(n / 2 + (sx + b.w / 2) / unit)
      const low = Math.floor(n / 2 + (sz - b.d / 2) / unit),
        high = Math.ceil(n / 2 + (sz + b.d / 2) / unit)
      const level = Math.round(4 * (y + 5))
      for (let j = low; j < high; j++)
        for (let k = left; k < right; k++) {
          const ix = j * n + k
          if (level > data[ix]) data[ix] = level
        }
    }
  }
  const atlas = new T.DataTexture(data, n, n, T.RedFormat)
  atlas.needsUpdate = true
  mesh.material.addEventListener('dispose', () => atlas.dispose())
  mesh.material.customProgramCacheKey = () => map.name
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.atlas = { value: atlas }
    shader.vertexShader =
      'varying vec3 sunCoord;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsunCoord=position;')
    shader.fragmentShader =
      'uniform sampler2D atlas; varying vec3 sunCoord;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 mapUV=.5+(sunCoord.xz+vec2(.59,-.41)*sunCoord.y)/400.;
      float shade=texture2D(atlas,mapUV).r*(255./4.)-5.-sunCoord.y;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.49,.82),smoothstep(.25,.52,shade));
      ${
        map.name === 'luna'
          ? `
        float windowLight = step(.38,vColor.r)*step(.45,vColor.g/vColor.r)*step(vColor.g/vColor.r,.59)*step(vColor.b,.102);
        diffuseColor.rgb = mix(diffuseColor.rgb*vec3(.4,.48,.85)+vec3(.012,.012,.032),vec3(1.,.48,.13),windowLight);
      `
          : ''
      }`,
      )
  }
}
export function scenery(scene: T.Scene, map: MapData) {
  const night = map.name === 'luna'
  scene.background = new T.Color(night ? 0x191840 : 0x9ae4ff)
  scene.fog = new T.FogExp2(night ? 0x494484 : 0xbce9fa, night ? 0.0074 : 0.0061)
  const sky = new T.Mesh(
    new T.SphereGeometry(420, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 sky; void main(){sky=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 sky;
    void main(){vec3 d=normalize(sky);
    float h=smoothstep(-.06,.63,d.y);
    vec3 c=mix(vec3(.98,.92,.74), vec3(.018,.286,.883),pow(h,.32));
    float s=clamp(dot(d,normalize(vec3(-.57,.4,-1.))),.0,1.);
    c+=vec3(1.,.83,.44)*(pow(s,32.)*.32+smoothstep(.998,.9985,s)*2.);
    ${
      night
        ? `
    c=mix(vec3(.95,.23,.185),vec3(.09,.075,.28),smoothstep(-.17,.24,d.y));
    c=mix(c,vec3(.008,.009,.065),smoothstep(.12,.65,d.y));
    vec2 st=vec2(atan(d.x,d.z),asin(d.y))*110.;
    float seed=fract(sin(dot(floor(st),vec2(17.74,38.3)))*981.83);
    c+=vec3(.82,.95,1.)*step(.966,seed)*(1.-smoothstep(.035,.19,length(fract(st)-.5)));
    c+=vec3(.45,.66,1.)*(pow(s,58.)*.26+smoothstep(.996,.9964,s)*2.);
    `
        : ''
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
    }),
  )
  sky.renderOrder = -1
  scene.add(sky)
  let seed = 316
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const b = new Batch(),
    far = new Batch()
  if (map.name !== 'patio') {
    far.box(0x13869d, 0, -15, 0, 390, 1, 390)
    for (let i = 0; i < 520; i++) {
      const a = (rnd() - 0.5) * 364,
        z = (rnd() - 0.5) * 364
      far.box(i % 6 === 0 ? 0xa5ebda : 0x28949f, a, -14.42, z, 1 + rnd() * 4, 0.08, 0.1 + rnd() * 0.3)
    }
  }
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2,
      x = Math.cos(angle),
      z = Math.sin(angle)
    if (i % 2 === 0) {
      const y = 35 + rnd() * 25
      for (let j = -2; j <= 2; j++)
        far.shape(
          'rock',
          0xffffff,
          x * 272 - z * 10 * j,
          y,
          z * 272 + x * 10 * j,
          32,
          32 - 10 * Math.abs(j),
          24,
        )
    }
    const border = 1 / Math.max(Math.abs(x), Math.abs(z))
    far.shape('cone', 0x5679a5, x * 218 * border, -4, z * 218 * border, 40, 44 + rnd() * 68, 40)
    for (let j = 0; j < 3; j++) {
      const dist = (192 + j * 10 + rnd() * 2) * border,
        cx = x * dist,
        cz = z * dist,
        y = 7 + rnd() * 18 + j * 5
      far.box(pale[i % 5], cx, y - 22, cz, 12, 44, 12)
      far.box(ivory, cx, y - 0.3, cz, 12.3, 0.6, 12.3)
      far.shape('cone', roof[(j + i) % 4], cx, y + 1.3, cz, 17, 3, 17)
      if (j === 0) {
        for (let k = 0; k < 3; k++)
          far.box(
            0x365076,
            cx - x * 6.2 - z * 2 * (k - 1),
            y - 2,
            cz - z * 6.2 + x * 2 * (k - 1),
            1.2,
            2.33,
            1.2,
          )
        far.shape('cone', 0x175f5b, cx * 0.9, y - 3, cz * 0.9, 2.34, 12, 2.34)
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.27,
      x = 186 * Math.sin(a),
      z = -186 * Math.cos(a),
      top = 29 + rnd() * 9
    far.box(0xffdfae, x, top - 15, z, 6, 30, 6)
    far.box(0xfff1ce, x, top, z, 6.9, 0.72, 6.9)
    far.box(0x584865, x, top + 2, z, 4.9, 4.2, 4.9)
    for (const sx of [-2.6, 2.6])
      for (const sz of [-2.6, 2.6]) far.box(ivory, x + sx, top + 2, z + sz, 0.88, 4.8, 0.88)
    far.box(ivory, x, top + 4.5, z, 7, 0.77, 7)
    far.ball(teal, x, top + 5, z, 6.1, 7, 6.1)
    far.tube(saffron, x, top + 8, z, 0.22, 4)
    far.ball(saffron, x, top + 10, z, 0.75)
  }
  const skyline = far.mesh(scene)
  if (night) skyline.material.color.setHex(0x766ca0)
  for (const box of map.solids) {
    const { kind, x, y, z, w, h, d, paint: i } = box
    if (kind === 'tower' && Math.max(Math.abs(x), Math.abs(z)) > 95) {
      const top = y + h / 2
      b.box(pale[i % 5], x, y, z, w, h, d)
      b.box(ivory, x, top - 0.22, z, w + 0.16, 0.44, d + 0.16)
      b.box(roof[i % 4], x, top - 0.95, z, w + 0.08, 0.35, d + 0.08)
      for (const face of [-1, 1])
        for (let j = -1; j <= 1; j++) {
          const glass = night && j % 2 ? 0xffbd36 : 0x195678
          b.box(glass, x + j * w * 0.26, top - 3, z + face * d * 0.5, Math.max(0.65, w * 0.13), 2, 0.08)
          b.box(glass, x + face * w * 0.5, top - 3, z + j * d * 0.26, 0.08, 2, Math.max(0.65, d * 0.13))
        }
    } else if (kind === 'tower') palette(b, pale[i % 5], x, y + h / 2, z, w, d, h, i, night)
    else if (kind === 'paving') {
      b.box(0xf3c586, x, y, z, w, h, d)
      for (let j = 2 - LIMIT.edge; j < LIMIT.edge; j += 2) {
        b.box(0xe7b87c, j, 0.008, 0, 0.039, 0.01, d)
        b.box(0xe7b87c, 0, 0.008, j, w, 0.01, 0.045)
      }
      for (const [r, c] of [
        [16, 0xce744d],
        [15.6, 0xffedb1],
        [14.8, 0x1d9897],
        [14.3, 0xffda94],
        [7, 0xeeeece],
        [5, 0x23999e],
        [4.66, 0xffc952],
        [4, 0xdf6d43],
      ])
        b.tube(c, 0, 0.102 - r * 0.005, 0, r, 0.014)
      b.box(ivory, 0, 0.1, 0, 1.5, 0.05, 1.5, Math.PI / 4)
    } else if (kind === 'bridge' || kind === 'awning') {
      b.box(kind === 'bridge' ? steel : ivory, x, y, z, w, h, d)
      if (kind === 'bridge') {
        for (const s of [-1, 1]) {
          const tx = w > d ? x : x + s * (w / 2 - 0.16),
            tz = w > d ? z + s * (d / 2 - 0.16) : z
          b.box(0xe5612d, tx, y + h / 2 + 0.02, tz, w > d ? w : 0.18, 0.04, w > d ? 0.18 : d)
          for (let j = 0; j < Math.max(w, d) / 2; j++) {
            const from = -Math.max(w, d) / 2 + 2 * j
            b.rod(
              0xb64532,
              tx + (w > d ? from : 0),
              y - 0.8,
              tz + (d > w ? from : 0),
              tx + (w > d ? from + 2 : 0),
              y - 0.04,
              tz + (d > w ? from + 2 : 0),
              0.15,
            )
          }
          b.box(0xab402b, tx, y - 0.8, tz, w > d ? w : 0.13, 0.13, w > d ? 0.13 : d)
        }
      }
      const n = Math.ceil(Math.max(w, d) * 1.4),
        color = kind === 'bridge' ? 0xe29e5a : i % 2 ? red : teal
      for (let j = 0; j < n; j++) {
        if (kind === 'awning' && j % 2) continue
        const t = (j + 0.5) / n - 0.5
        b.box(
          color,
          x + (w > d ? w * t : 0),
          y + h / 2,
          z + (d > w ? d * t : 0),
          w > d ? w / n - 0.028 : w,
          0.026,
          d > w ? d / n - 0.028 : d,
        )
        if (kind === 'awning') {
          const side = Math.sign(w > d ? z : x)
          b.box(
            color,
            x + (w > d ? w * t : (-w * side) / 2),
            y,
            z + (d > w ? d * t : (-d * side) / 2),
            w > d ? w / n - 0.028 : 0.15,
            0.74,
            d > w ? d / n - 0.028 : 0.15,
          )
        }
      }
    } else if (kind === 'mast') {
      b.box(red, x, y, z, w, h, d)
      for (let j = -5; j < 7; j += 2) {
        b.box(ivory, x, y + j, z, 1.08, 0.56, 1.08)
        b.box(trim, x, y + j + 0.56, z, 1.12, 0.24, 1.12)
      }
      b.tube(steel, x, y - h / 2 + 0.85, z, 1.75, 1.78)
      b.tube(ink, x, y + h / 2 + 0.6, z, 1.43, 0.44)
      b.ball(saffron, x, y + h / 2 + 1.14, z, 0.87)
    } else {
      b.box(saffron, x, y, z, w, h, d)
      b.box(trim, x, y - 0.36, z, w + 0.09, 0.15, d + 0.09)
      for (let j = -4; j <= 4; j++)
        b.box(
          red,
          x + (w > d ? j : 0),
          y,
          z + (d > w ? j : 0),
          w > d ? 0.33 : w + 0.01,
          h + 0.02,
          d > w ? 0.33 : d + 0.01,
          0,
          w < d ? 0.31 : 0,
          w > d ? 0.31 : 0,
        )
    }
  }
  // Paper garlands span the outer streets, above the playable arc.
  for (let i = 0; i < 4; i++) {
    const theta = (i * Math.PI) / 2
    const point = (j: number) => {
      const t = j / 30
      return [
        (t * 47 - 23.5) * Math.cos(theta) - 24 * Math.sin(theta),
        15 - 3.4 * Math.sin(Math.PI * t),
        -(t * 47 - 23.5) * Math.sin(theta) - 24 * Math.cos(theta),
      ] as const
    }
    for (let j = 0; j < 30; j++) {
      const [x, y, z] = point(j)
      b.rod(ink, x, y, z, ...point(j + 1), 0.042)
      const c = [red, teal, ivory, saffron][(j + i) % 4]
      b.box(c, x, y - 0.48, z, 0.85, 0.87, 0.026, theta, 0.12, 0.785)
    }
  }
  b.rod(ink, -76, 22, -10, 76, 22, -10, 0.06)
  b.rod(ink, 10, 23, -76, 10, 23, 76, 0.06)
  festival(scene, b, map, rnd)
  const bustle = streetLife(scene, b, map, rnd)
  paintShadows(b.mesh(scene), map)
  const tram = cablecar().mesh(scene),
    tram2 = cablecar().mesh(scene)
  tram2.rotation.y = Math.PI / 2
  const kites = [
    kite(scene, red, -13, 20, -18, 1.39),
    kite(scene, saffron, 16, 25, -30, 1),
    kite(scene, teal, -25, 20, 16, 1.4),
    kite(scene, red, 10, 18, 35, 1.55),
  ]
  const blimp = airship(scene)
  const heights = kites.map((m) => m.position.y)
  return (s: number) => {
    bustle(s)
    blimp.position.set(72 * Math.cos(0.047 * s), 51 + Math.sin(0.45 * s) * 1.8, -96)
    blimp.rotation.y = Math.cos(0.047 * s) * 0.7
    tram.position.set(Math.sin(0.148 * s) * 38, 19, -10)
    tram2.position.set(10, 20, Math.cos(0.165 * s) * 38)
    kites.forEach((m, i) => {
      m.rotation.z = 0.4 * Math.cos(0.94 * s + i)
      m.rotation.y = -i * 0.8
      m.position.y = heights[i] + Math.sin(0.67 * s + i) * 0.47
    })
  }
}

export function courier(parent: T.Group, team: number, skin: number) {
  const accent = [0xe64034, 0x00d2b6, 0xff9833, 0x7744dd, 0x16dcff, 0xff4388, 0x8ee833, 0x05857f][skin] ?? red
  const coat =
    team === 2
      ? 0x1678e1
      : team === 1
        ? saffron
        : ([saffron, 0xf55548, 0x4d43ab, 0xffb043, 0x107b93, 0x8f2e68, 0x037365, 0xd44927][skin] ?? saffron)
  const b = new Batch(),
    root = new T.Group()
  parent.add(root)
  b.ball(coat, 0, 1.09, 0, 0.74, 0.79, 0.5)
  b.tube(ink, 0, 0.85, 0, 0.5, 0.19)
  b.box(0x77402e, 0, 0.87, -0.01, 0.57, 0.12, 0.42)
  b.box(saffron, 0, 0.875, -0.23, 0.18, 0.12, 0.055)
  b.rod(0x77352c, -0.28, 1.36, -0.15, 0.2, 0.9, -0.25, 0.083)
  const arms = [-1, 1].map((s) => {
    const arm = new Batch()
    arm.ball(coat, 0, 0, 0, 0.27, 0.32, 0.3)
    arm.rod(coat, 0, -0.02, 0, -s * 0.07, -0.18, -0.29, 0.21, true)
    arm.rod(0x6b3927, -s * 0.07, -0.18, -0.29, 0.18 - s * 0.32, 0.08, -0.52 + s * 0.18, 0.152, true)
    arm.ball(accent, 0, -0.12, -0.22, 0.23)
    if (s === 1) {
      arm.box(0x7b4532, -0.13, 0.08, -0.39, 0.13, 0.14, 0.73)
      arm.rod(ink, -0.13, 0.15, -0.47, -0.13, 0.15, -1.08, 0.078, true)
      arm.rod(saffron, -0.13, 0.15, -1.02, -0.13, 0.15, -1.08, 0.098, true)
    }
    const m = arm.mesh(root)
    m.position.set(s * 0.32, 1.24, 0)
    return m
  })
  b.tube(accent, 0, 1.41, 0, 0.57, 0.16)
  b.ball(ivory, 0, 1.67, 0, 0.61, 0.62, 0.61)
  b.ball(accent, 0, 1.75, 0, 0.15, 0.49, 0.61)
  b.ball(ink, 0, 1.67, -0.16, 0.618, 0.328, 0.41)
  b.box(0x6bf3ed, -0.087, 1.69, -0.344, 0.225, 0.035, 0.03)
  for (const s of [-1, 1]) b.ball(trim, 0.285 * s, 1.62, 0, 0.14, 0.24, 0.29)
  const body = b.mesh(root)
  const legs = [-1, 1].map((s) => {
    const leg = new Batch()
    leg.rod(ink, 0, 0, 0, 0, -0.71, 0, 0.232, true)
    leg.tube(0x583631, 0, -0.617, 0, 0.24, 0.28)
    leg.tube(saffron, 0, -0.54, 0, 0.25, 0.056)
    leg.box(0x53333a, 0, -0.716, -0.056, 0.248, 0.16, 0.396)
    leg.box(ink, 0, -0.79, -0.056, 0.25, 0.052, 0.398)
    const m = leg.mesh(root)
    m.position.set(0.148 * s, 0.82, 0)
    return m
  })
  let joint: T.Object3D = root
  const scarf = Array.from({ length: 5 }, (_, i) => {
    const cloth = new Batch()
    cloth.box(accent, 0, 0, 0.11, 0.24, 0.03, 0.235)
    if (i === 3) cloth.box(ivory, 0, 0, 0.135, 0.25, 0.034, 0.065)
    const patch = cloth.mesh(joint)
    patch.position.set(0, i ? 0 : 1.42, i ? 0.218 : 0.2)
    joint = patch
    return patch
  })
  const shade = new Batch()
  shade.tube(0x673f52, 0, 0, 0, 0.94, 0.02)
  const shadow = shade.mesh(root)
  shadow.position.y = 0.048
  return { root, legs, scarf, body, shadow, arms }
}
export function firearm(parent: T.Scene, pistol: boolean) {
  const b = new Batch(),
    group = new T.Group()
  const gold = 0xe6a241,
    leather = 0x683a2d,
    walnut = 0x9b4524,
    wood = 0xc16331
  const pipe = (c: number, y: number, z: number, w: number, h: number) =>
    b.tube(c, 0, y, z, w, h, Math.PI / 2)
  // Blued receiver, fine brass fillets, walnut stock and working bolt.
  b.box(ink, 0, 0, -0.05, 0.09, 0.08, 0.4)
  b.box(walnut, 0, -0.051, 0.009, 0.102, 0.082, 0.39)
  b.box(wood, 0, -0.025, 0.009, 0.104, 0.018, 0.424)
  b.box(0x6f3927, 0, -0.05, 0.206, 0.104, 0.083, 0.011)
  b.box(0xe6a241, 0, -0.05, 0.213, 0.052, 0.052, 0.01, 0, 0, Math.PI / 4)
  b.box(teal, 0, -0.05, 0.219, 0.032, 0.032, 0.01, 0, 0, Math.PI / 4)
  for (let i = 0; i < 5; i++) b.box(0xdf9142, -0.051, -0.052, 0.05 - i * 0.018, 0.004, 0.027, 0.005, 0, 0.34)
  b.box(gold, 0, -0.023, 0.009, 0.106, 0.004, 0.425)
  pipe(steel, 0.013, -0.08, 0.086, 0.39)
  pipe(ink, 0.015, pistol ? -0.21 : -0.46, 0.05, pistol ? 0.22 : 0.98)
  pipe(gold, 0.015, pistol ? -0.294 : -0.938, 0.056, 0.048)
  pipe(ink, 0.015, pistol ? -0.31 : -0.973, 0.064, 0.03)
  for (const z of [0.083, -0.122, -0.219]) {
    pipe(gold, 0.012, z, 0.092, 0.012)
    b.box(gold, 0, -0.037, z, 0.106, 0.083, 0.012)
  }
  if (!pistol) {
    b.box(walnut, 0, -0.027, -0.428, 0.084, 0.07, 0.49)
    b.box(wood, 0, -0.006, -0.428, 0.086, 0.014, 0.49)
    for (let i = 0; i < 6; i++) b.box(leather, 0, -0.03, -0.413 - 0.019 * i, 0.088, 0.054, 0.01)
    for (const z of [-0.58, -0.619]) b.box(ink, 0, -0.023, z, 0.095, 0.085, 0.018)
    for (const z of [0.024, -0.192]) {
      b.box(ink, 0, 0.067, z, 0.054, 0.079, 0.046)
      b.box(gold, 0, 0.067, z, 0.055, 0.079, 0.01)
    }
    pipe(ink, 0.11, -0.091, 0.084, 0.45)
    pipe(steel, 0.11, -0.284, 0.132, 0.125)
    pipe(ink, 0.11, 0.087, 0.132, 0.124)
    for (const z of [0.066, 0.118, 0.148, -0.316, -0.238, -0.14]) pipe(gold, 0.11, z, 0.135, 0.009)
    pipe(0x081a31, 0.11, 0.151, 0.113, 0.018)
    pipe(0x024971, 0.11, 0.16, 0.095, 0.004)
    b.box(0x022242, 0, 0.11, 0.163, 0.085, 0.001, 0.001)
    b.box(0x022242, 0, 0.11, 0.163, 0.001, 0.085, 0.001)
    b.ball(saffron, 0, 0.11, 0.164, 0.005)
    b.ball(0x6ee6ff, -0.018, 0.131, 0.162, 0.051, 0.023, 0.005)
    b.ball(ivory, -0.032, 0.123, 0.163, 0.01)
    b.tube(ink, 0, 0.165, -0.069, 0.086, 0.076)
    b.tube(gold, 0, 0.193, -0.069, 0.09, 0.009)
    b.rod(steel, -0.069, 0.106, -0.069, 0.069, 0.106, -0.069, 0.058, true)
  } else {
    b.box(steel, 0, 0.031, -0.103, 0.074, 0.06, 0.417)
    b.box(gold, 0, 0.056, -0.103, 0.075, 0.008, 0.417)
    for (const x of [-0.026, 0.026]) b.box(ink, x, 0.073, 0.082, 0.018, 0.029, 0.054)
    b.box(red, 0, 0.071, -0.28, 0.016, 0.038, 0.014)
  }
  // Glove, articulated fingers, rolled jacket cuffs.
  const glove = new Batch()
  glove.rod(leather, 0.06, -0.123, 0.057, 0.087, -0.22, 0.191, 0.14, true)
  glove.rod(saffron, 0.09, -0.231, 0.19, 0.194, -0.325, 0.381, 0.18, true)
  glove.ball(leather, 0.042, -0.084, 0.006, 0.148, 0.178, 0.206)
  glove.rod(ink, 0.066, -0.125, 0.076, 0.08, -0.161, 0.13, 0.165, true)
  glove.rod(gold, 0.066, -0.131, 0.082, 0.07, -0.14, 0.092, 0.168, true)
  for (let j = 0; j < 4; j++)
    glove.rod(
      0x9e5b38,
      0.092,
      -0.068 + j * 0.016,
      0.025 - j * 0.022,
      0.063,
      -0.026 + j * 0.008,
      0.023 - j * 0.022,
      0.039,
      true,
    )
  const hand = glove.mesh(group)
  const support = pistol ? -0.065 : -0.388
  b.rod(saffron, -0.117, -0.15, support, -0.343, -0.43, support + 0.22, 0.152, true)
  b.rod(ink, -0.084, -0.121, support, -0.129, -0.178, support + 0.026, 0.153, true)
  b.ball(0x924c2c, -0.047, -0.071, support, 0.145, 0.149, 0.19)
  b.rod(leather, -0.09, -0.051, support + 0.047, -0.062, 0.008, support - 0.031, 0.058, true)
  for (let i = 0; i < 4; i++)
    b.rod(
      leather,
      0.056,
      -0.083,
      support - 0.066 + i * 0.043,
      0.055,
      -0.022,
      support - 0.066 + i * 0.043,
      0.043,
      true,
    )
  // Brass wind dial and a ceramic side panel with racing stripes.
  for (const side of [-1, 1]) {
    b.box(0x298888, 0.054 * side, -0.002, 0.008, 0.006, 0.052, 0.134)
    for (let j = 0; j < 4; j++)
      b.box(ivory, 0.058 * side, -0.002, 0.036 - j * 0.022, 0.004, 0.044, 0.01, 0, 0.37)
    b.box(0x152238, 0.049 * side, -0.049, -0.134, 0.014, 0.066, 0.064)
    b.ball(gold, 0.055 * side, -0.043, -0.134, 0.016)
    b.ball(ink, 0.055 * side, -0.079, -0.134, 0.012)
  }
  b.box(0x7f3024, 0, -0.009, 0.201, 0.102, 0.024, 0.039)
  b.box(gold, 0, 0.004, 0.206, 0.109, 0.007, 0.012)
  if (!pistol) {
    for (let j = 0; j < 24; j++) {
      const theta = (j * Math.PI) / 12
      b.box(
        j % 6 ? gold : ivory,
        Math.cos(theta) * 0.061,
        0.11 + Math.sin(theta) * 0.061,
        0.157,
        0.003,
        j % 6 ? 0.004 : 0.009,
        0.005,
        0,
        0,
        theta - Math.PI / 2,
      )
    }
    b.tube(gold, 0, 0.203, -0.069, 0.054, 0.006)
    b.tube(teal, 0, 0.209, -0.069, 0.042, 0.008)
    b.box(0xa94224, -0.054, 0.059, -0.01, 0.012, 0.035, 0.188)
    b.rod(gold, -0.063, 0.07, 0.055, -0.063, 0.07, -0.09, 0.008, true)
  }
  b.mesh(group)
  const lever = new Batch()
  lever.rod(steel, 0, 0, 0, 0.118, 0, 0.03, 0.029, true)
  lever.ball(gold, 0.119, 0, 0.03, 0.064)
  const bolt = lever.mesh(group)
  bolt.position.set(0, 0.024, 0.056)
  bolt.visible = !pistol
  const slide = new Batch()
  slide.box(0x132138, 0, 0.031, 0.116, 0.071, 0.061, 0.021)
  slide.box(gold, 0, 0.057, 0.116, 0.072, 0.01, 0.022)
  const hammer = slide.mesh(group)
  hammer.visible = pistol
  const brass = new Batch()
  brass.tube(0xffbd47, 0, 0, 0, 0.023, 0.066)
  brass.tube(ink, 0, 0.034, 0, 0.018, 0.003)
  brass.tube(0x874503, 0, -0.026, 0, 0.024, 0.004)
  brass.tube(0xffefb0, 0, -0.032, 0, 0.025, 0.004)
  const casing = brass.mesh(group)
  const flare = new T.Group()
  const spike = new T.OctahedronGeometry()
  const goldTip = new T.MeshBasicMaterial({ color: 0xffbb2e })
  const warm = new T.MeshBasicMaterial({ color: 0xfffcd8 })
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI) / 3,
      center = i === 6
    const ray = new T.Mesh(spike, center ? warm : goldTip)
    ray.rotation.set(0, 0, a)
    ray.rotateX(center ? Math.PI / 2 : -0.7)
    ray.scale.set(center ? 0.073 : 0.025, center ? 0.28 : 0.13, center ? 0.073 : 0.028)
    if (!center) ray.position.set(-0.079 * Math.sin(a), 0.079 * Math.cos(a), -0.05)
    flare.add(ray)
  }
  flare.position.set(0, 0.015, pistol ? -0.337 : -1.04)
  group.add(flare)
  parent.add(group)
  return { group, bolt, hammer, casing, flare, hand }
}
export function destroyScene(scene: T.Object3D) {
  scene.traverse((obj) => {
    if (obj instanceof T.InstancedMesh) obj.dispose()
    if (
      obj instanceof T.Mesh ||
      obj instanceof T.Line ||
      obj instanceof T.Points ||
      obj instanceof T.Sprite
    ) {
      obj.geometry.dispose()
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
      else {
        obj.material.map?.dispose()
        obj.material.dispose()
      }
    }
  })
  scene.clear()
}

function airship(scene: T.Scene) {
  const body = new Batch()
  body.ball(0xffbe2e, 0, 0, 0, 25, 8, 8)
  body.ball(red, 0, 0, 0, 18, 8.2, 8.2)
  body.ball(ivory, 0, 0, 0, 6, 8.3, 8.3)
  body.box(red, -10, 0, 0, 2, 8, 0.4, 0, 0, 0.44)
  body.box(trim, -10, 0, 0, 2, 0.5, 8, -0.44)
  body.box(ink, 0, -5, 0, 6, 1.4, 2)
  for (const s of [-1, 1]) {
    body.rod(ink, s * 5, -3, 0, s * 2, -5, 0, 0.18)
    for (let i = -2; i < 3; i++) body.box(0x6ed8f5, i, -5, s, 0.75, 0.68, 0.18)
    body.box(teal, 0, 0, s * 4.17, 2, 2, 0.1, 0, 0, Math.PI / 4)
  }
  return body.mesh(scene)
}
function festival(scene: T.Scene, b: Batch, map: MapData, rnd: () => number) {
  function pennant(x: number, y: number, z: number, angle: number, i: number, height: number) {
    const screen = document.createElement('canvas')
    screen.width = 256
    screen.height = 512
    const ctx = screen.getContext('2d')!
    const shade = ['#006b77', '#b92239', '#dd582c', '#123768'][i % 4]
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 256, 512)
    for (let j = 0; j < 14; j++) {
      ctx.fillStyle = 'rgba(255,255,255,.08)'
      ctx.beginPath()
      ctx.moveTo(0, 20 + j * 42)
      ctx.lineTo(256, j * 42 - 162)
      ctx.lineTo(256, j * 42 - 150)
      ctx.lineTo(0, 32 + j * 42)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = '#fff5d2'
    ctx.fillRect(22, 29, 212, 6)
    ctx.fillRect(22, 459, 212, 6)
    ctx.translate(128, 147)
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-64, -64, 128, 128)
    ctx.fillStyle = shade
    ctx.fillRect(-49, -49, 98, 98)
    ctx.fillStyle = '#ffcf39'
    ctx.fillRect(-32, -32, 64, 64)
    ctx.rotate(-Math.PI / 4)
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 156px Arial'
    ctx.fillStyle = '#fff5d2'
    ctx.fillText('0' + (1 + (i % 4)), 0, 228, 202)
    ctx.font = '900 29px Arial'
    ctx.fillText(['DOCK', 'WORKSHOP', 'LOOKOUT', 'CANAL'][i % 4], 0, 275)
    const tex = new T.CanvasTexture(screen)
    tex.colorSpace = T.SRGBColorSpace
    const mesh = new T.Mesh(new T.PlaneGeometry(height * 0.49, height), new T.MeshBasicMaterial({ map: tex }))
    mesh.position.set(x, y, z)
    mesh.rotation.y = angle
    scene.add(mesh)
  }
  const palm = (x: number, y: number, z: number, h: number) => {
    b.tube(0x94412f, x, y + h / 2, z, 0.42, h)
    for (let j = 0; j < 7; j++) {
      const a = j * 0.8976
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const green = [0x1b8568, 0x4fbe73, 0x258b67, 0x77bc44][j % 4]
      const dy = 0.55 + rnd() * 1.2
      b.rod(green, x, y + h, z, x + 1.52 * dx, y + h + dy, z + 1.52 * dz, 0.7)
      b.rod(green, x + 1.52 * dx, y + h + dy, z + 1.52 * dz, x + 2.68 * dx, y + h - 0.13, z + 2.68 * dz, 0.48)
    }
    for (let j = 0; j < 4; j++)
      b.ball(0xd47c31, x + 0.29 * Math.cos(1.57 * j), y + h, z + 0.29 * Math.sin(1.57 * j), 0.46)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      c = Math.cos(a),
      s = Math.sin(a)
    const rot = (x: number, y: number, z: number): [number, number, number] => [
      x * c + z * s,
      y,
      z * c - x * s,
    ]
    // Mark the four grappling towers as numbered districts.
    pennant(...rot(-10.3, map.name === 'patio' ? 5.3 : 8.8, 17.56), a, i, 5.2)
    const outer = map.solids.find(
      (o) =>
        o.kind === 'tower' &&
        Math.abs(o.x - rot(1, 0, -54)[0]) < 0.05 &&
        Math.abs(o.z - rot(1, 0, -54)[2]) < 0.05,
    )!
    const top = outer.y + outer.h / 2
    pennant(...rot(1, top - 6.5, -45), a, i, 11)
    b.tube(ink, ...rot(1, top + 8, -57), 0.24, 9)
    for (let j = 0; j < 3; j++) {
      b.tube(red, ...rot(1, top + 7 + j * 1.45, -57), 0.28, 0.8)
      b.box(0xf55c2a, ...rot(2.65, top + 10 + j * 0.52, -57), 3, 0.28, 0.09, a)
    }
    b.ball(saffron, ...rot(1, top + 12.55, -57), 0.68)
    // Hanging gardens along street corners.
    for (let j = 0; j < 9; j++) {
      const x = -12.9 + j * 0.29
      const y = (map.name === 'patio' ? 8 : 12) - rnd() * 0.38
      b.shape('rock', j % 2 ? 0x479949 : 0x206a55, ...rot(x, y, 17.24), 1.07, 0.96, 1.12)
      b.shape('cone', 0x287554, ...rot(x, y - 0.4, 17.43), 0.53, 0.75 + rnd() * 1.9, 0.53, 0, Math.PI)
      if (j % 3 === 0) b.ball(0xff5377, ...rot(x, y + 0.29, 17.66), 0.49)
    }
    for (const [px, pz, h] of [
      [-13, 15, 4.1],
      [23, 26, 5],
      [-48, 44, 4.1],
      [-24, 45, 3.8],
    ]) {
      const [x, _, z] = rot(px, 0, pz)
      let y = -20
      for (const o of map.solids)
        if (Math.abs(o.x - x) <= o.w / 2 && Math.abs(o.z - z) <= o.d / 2) y = Math.max(y, o.y + o.h / 2)
      if (y > -1) palm(x, y, z, h)
    }
    // Wind arrows on the spring awnings and near the ledge of the start roof.
    for (const [px, py, pz] of [
      [10, 4.065, 18],
      [-13, 8.065, 46],
      [27, 5.065, 39],
      [-16, 10.065, 68],
      [21, 9.065, 67],
      [-4, 6.056, 22],
      [4, 6.056, 22],
    ]) {
      for (const dx of [-1, 1])
        for (let j = 0; j < 2; j++) {
          b.rod(ink, ...rot(px, py, pz - j * 0.6), ...rot(px + 0.95 * dx, py, pz + 0.58 - j * 0.6), 0.24)
          b.rod(
            0xffec47,
            ...rot(px, py + 0.071, pz - j * 0.6),
            ...rot(px + 0.95 * dx, py + 0.071, pz + 0.58 - j * 0.6),
            0.13,
          )
        }
    }
    // Cross-braced maintenance bridge on each crane.
    for (let k = 0; k < 4; k++) {
      b.rod(0xb1362b, ...rot(-6, 17.6, 17.1 + k), ...rot(-6, 16.2 + k * 0.3, 20.8), 0.15)
    }
  }
}

/** Street props share the shadow atlas. The flock and fabric use small dynamic batches. */
function streetLife(scene: T.Scene, b: Batch, map: MapData, rnd: () => number) {
  const night = map.name === 'luna'
  const glow = new Batch()
  const halos: number[] = []
  const linens: T.Mesh[] = []
  const bells: T.Mesh[] = []
  for (let quarter = 0; quarter < 4; quarter++) {
    const a = (quarter * Math.PI) / 2
    const at = (x: number, y: number, z: number): [number, number, number] => [
      x * Math.cos(a) + z * Math.sin(a),
      y,
      z * Math.cos(a) - x * Math.sin(a),
    ]
    // Distinct station colours and matching illuminated inlays at both ends
    // of each outer bridge help players orient themselves after a swing.
    const accent = [0x19e5cc, 0xff8444, 0xe49cff, 0xffdd39][quarter]
    for (const [x, y, z] of [
      [-4, 12, 72],
      [-75, map.name === 'luna' ? 29 : map.name === 'patio' ? 18 : 23, 65],
      [38, 18, 67],
      [0, map.name === 'luna' ? 40 : map.name === 'patio' ? 30 : 36, 113.5],
      [-35, 6, 105],
      [38, 18, 106],
    ]) {
      b.box(ink, ...at(x, y - 4, z - 0.24), 5.4, 5.2, 0.16, a)
      glow.box(accent, ...at(x, y - 1.45, z - 0.35), 5.45, 0.19, 0.09, a)
      for (const dx of [-1, 1]) {
        glow.rod(accent, ...at(x + dx * 1.64, y - 4.47, z - 0.37), ...at(x, y - 2.58, z - 0.37), 0.39)
        glow.rod(ivory, ...at(x + dx * 0.96, y - 4.57, z - 0.37), ...at(x, y - 3.49, z - 0.37), 0.25)
      }
      for (let i = 0; i <= quarter; i++)
        glow.box(accent, ...at(x + (i - quarter * 0.5) * 0.9, y - 5.65, z - 0.37), 0.55, 0.35, 0.1, a)
    }
    for (const [x, y, z] of [
      [-54.5, 6, 75],
      [-20, 6, 76],
      [17.5, 12, 76],
      [56, 18, 74],
      [-55, 6, 114],
      [-94, 12, 113],
      [18, 6, 143],
      [78, 6, 143],
    ]) {
      for (const sign of [-1, 1]) {
        glow.box(accent, ...at(x, y + 0.045, z + sign * 1.54), 6, 0.065, 0.15, a)
        for (let j = -2; j <= 2; j++)
          glow.rod(
            accent,
            ...at(x + j * 1.4 - 0.4, y + 0.078, z + sign * 0.87),
            ...at(x + j * 1.4, y + 0.078, z),
            0.12,
          )
      }
    }
    for (const x of [-40, -30]) {
      glow.box(accent, ...at(x, 6.04, 71.5), 0.2, 0.08, 4.4, a)
      glow.box(accent, ...at(x, 4.63, 68.9), 0.21, 2.66, 0.3, a)
    }
    const bell = new Batch()
    bell.rod(ink, 0, 0, 0, 0, -0.62, 0, 0.16)
    bell.shape('cone', 0xe19738, 0, -1.2, 0, 1.62, 1.34, 1.62)
    bell.tube(0xffc84c, 0, -1.91, 0, 1.96, 0.23)
    bell.tube(ink, 0, -2.04, 0, 1.64, 0.08)
    bell.ball(saffron, 0, -2.17, 0, 0.49)
    const bronze = bell.mesh(scene)
    bronze.position.set(...at(-39, 31, 45))
    bells.push(bronze)
    // Laundry and festival lamps hung between corner blocks.
    const laundry = new Batch()
    for (let i = 0; i < 11; i++) {
      const x = -18 + i * 1.6,
        y = -Math.sin((i * Math.PI) / 11) * 1.6
      b.rod(
        ink,
        ...at(x, y + 13.6, 32),
        ...at(x + 1.6, 13.6 - Math.sin(((i + 1) * Math.PI) / 11) * 1.6, 32),
        0.04,
      )
      if (night) {
        halos.push(...at(x, y + 13.11, 32))
        glow.tube(0xffac3c, ...at(x, y + 13.11, 32), 0.61, 0.87)
        glow.tube(0xffdf85, ...at(x, y + 13.11, 32), 0.625, 0.54)
        glow.tube(trim, ...at(x, y + 12.65, 32), 0.4, 0.16)
        glow.tube(saffron, ...at(x, y + 12.31, 32), 0.07, 0.59)
      } else {
        const dye = [0x26aaa0, 0xe8633f, ivory, saffron, 0x535db3][i % 5]
        laundry.box(dye, x, y - 0.57, 0, 0.89, 1.22, 0.042, 0, 0, Math.cos(i) * 0.09)
        if (i % 2) laundry.box(dye, x, y - 0.25, 0, 1.46, 0.41, 0.052)
        laundry.box(ivory, x, y - 0.76, 0, 0.88, 0.1, 0.057)
        for (const dx of [-0.31, 0.31]) laundry.box(trim, x + dx, y, 0, 0.06, 0.24, 0.1)
      }
    }
    if (!night) {
      const washing = laundry.mesh(scene)
      washing.position.set(...at(0, 13.6, 32))
      washing.rotation.y = a
      linens.push(washing)
    }
    // Orange market tucked into the underside of the spring awnings.
    if (map.name === 'patio') {
      for (const x of [6.3, 13.7]) b.tube(trim, ...at(x, 2, 19.76), 0.16, 4)
      for (let k = 0; k < 4; k++) {
        const x = 7.1 + k * 1.83
        b.box(0x85412d, ...at(x, 0.44, 19.38), 1.65, 0.88, 1, a)
        for (let j = 0; j < 3; j++) b.box(0xc5773e, ...at(x, 0.32 + j * 0.22, 18.87), 1.68, 0.14, 0.051, a)
        for (let n = 0; n < 9; n++) {
          b.shape(
            'rock',
            [saffron, 0xff583c, 0x80bd37, 0xfc9340][k],
            ...at(x - 0.65 + n * 0.16, 0.96 + rnd() * 0.12, 19.1 + rnd() * 0.5),
            0.34,
            0.36,
            0.34,
          )
        }
      }
    }
    for (let i = 0; i < 12; i++) {
      const x = -14 + i * 2.5
      const y = 14.55 - 3.4 * Math.sin(((x + 23.5) / 47) * Math.PI)
      glow.ball(night ? 0xffde84 : ivory, ...at(x, y, -24), night ? 0.42 : 0.18)
      if (night) {
        halos.push(...at(x, y - 0.47, -24))
        glow.ball(0xff813f, ...at(x, y - 0.47, -24), 0.65, 0.96, 0.65)
        glow.tube(0xffd265, ...at(x, y - 0.46, -24), 0.64, 0.34)
        glow.tube(saffron, ...at(x, y - 1.18, -24), 0.053, 0.77)
      }
    }
  }
  glow.mesh(scene)
  if (night) {
    const lights = new T.BufferGeometry()
    lights.setAttribute('position', new T.Float32BufferAttribute(halos, 3))
    const screenGlow = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          p.z+=.38;
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(920.*projectionMatrix[1][1]/max(1.,-p.z),1.,176.);
        }
      `,
      fragmentShader: `
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          gl_FragColor=vec4(1.,.46,.1,pow(max(1.-r,0.),2.2)*.61);
        }
      `,
    })
    scene.add(new T.Points(lights, screenGlow))
  }
  // Floor jets in the centre mosaic leave sightlines and running routes open.
  const spray = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.055, 0),
    new T.MeshBasicMaterial({ color: 0x8cffff }),
    64,
  )
  if (map.name === 'patio') {
    scene.add(spray)
    spray.frustumCulled = false
  } else {
    spray.geometry.dispose()
    spray.material.dispose()
  }
  const mark = new T.Object3D()
  const gulls = Array.from({ length: 9 }, () => {
    const bird = new T.Group()
    scene.add(bird)
    const plumage = new Batch()
    plumage.ball(ivory, 0, 0, 0, 0.25, 0.3, 0.69)
    plumage.ball(ivory, 0, 0.13, -0.26, 0.25)
    plumage.rod(saffron, 0, 0.12, -0.28, 0, 0.12, -0.52, 0.095)
    plumage.mesh(bird)
    const wings = [-1, 1].map((s) => {
      const wing = new Batch()
      wing.rod(ivory, 0, 0, 0, s * 0.38, 0.17, 0.1, 0.14)
      wing.rod(ivory, s * 0.38, 0.17, 0.1, s * 0.77, 0.09, 0.22, 0.115)
      wing.rod(ink, s * 0.77, 0.09, 0.22, s * 0.96, 0.015, 0.36, 0.081)
      return wing.mesh(bird)
    })
    return { bird, wings }
  })
  return (s: number) => {
    gulls.forEach(({ bird, wings }, i) => {
      const theta = s * 0.237 + i * 0.078,
        r = 22 + 4 * Math.sin(i * 1.2)
      bird.position.set(
        r * Math.cos(theta),
        21 + Math.sin(s * 0.71 + i * 0.9) * 1.55 + (i % 3),
        r * Math.sin(theta),
      )
      bird.rotation.y = Math.PI - theta
      for (let j = 0; j < 2; j++)
        wings[j].rotation.z =
          (j ? 1 : -1) * (0.12 + 0.58 * Math.sin(s * 7 + i) * Math.max(0.05, Math.sin(s * 1.38 + i)))
    })
    for (let i = 0; i < 4; i++) {
      if (linens[i]) linens[i].rotation.x = 0.15 * Math.cos(s * 2.68 + i) + 0.21
      bells[i].rotation.z = Math.sin(s * 2.6 + i) * 0.25
    }
    if (map.name !== 'patio') return
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI) / 4,
        t = (s * 1.55 + i * 0.033) % 1
      mark.position.set(
        Math.sin(a) * (1 + t),
        0.14 + 4 * t * (1 - t) * (0.89 + 0.23 * Math.sin(s * 2)),
        Math.cos(a) * (1 + t),
      )
      mark.scale.set(1, 2.5 - Math.sin(t * Math.PI), 1)
      mark.updateMatrix()
      spray.setMatrixAt(i, mark.matrix)
    }
    spray.instanceMatrix.needsUpdate = true
  }
}
