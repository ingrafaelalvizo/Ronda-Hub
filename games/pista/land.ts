// The miniature world around a course: terrain, sea, woods, landmarks and a crowd that reacts.
import * as T from 'three'
import type { World } from '../common/stage'
import { clear, landAt, landSize, landStep, noise, water, type Course } from './course'
import { palettes } from './look'
import { Bag, Finishes, type Finish } from './mesh'
import { boat, flower, grove, gull, landmark, pennant, person, seats, treesOf, tuft } from './props'
import { Road } from './road'
import { cell, decorKinds, size, type Theme } from './track'

const reach = (size * cell) / 2
const shared = { time: { value: 0 }, cheer: { value: 0.25 }, hot: { value: new T.Vector3(0, -999, 0) } }
// Adds vertex motion to a standard material. The snippet moves `transformed` and may read `place`, the instance origin.
function animate(m: T.MeshStandardMaterial, name: string, code: string) {
  m.customProgramCacheKey = () => 'pista-' + name
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time, cheer; uniform vec3 hot;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 place = (modelMatrix * instanceMatrix)[3].xyz;
        #else
          vec3 place = modelMatrix[3].xyz;
        #endif
        ${code}`,
      )
  }
  return m
}
const sway = (
  k: string,
) => `float gust = sin(time * 1.6 + place.x * .11 + place.z * .13) + .5 * sin(time * 3.7 + place.x * .5);
  transformed.xz += vec2(gust, gust * .6) * ${k} * position.y * position.y;`
const seaCode = {
  head: `uniform sampler2D ground; uniform float time; uniform vec3 shallow, deep; varying vec3 vSea;
    float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1)), f.x), f.y); }`,
  color: `#include <color_fragment>
    vec2 su = vSea.xz / ${(reach * 2).toFixed(1)} + .5;
    float inside = step(0., su.x) * step(su.x, 1.) * step(0., su.y) * step(su.y, 1.);
    float down = mix(8., ${water.toFixed(2)} - texture2D(ground, su).r, inside);
    float swell = n2(vSea.xz * .09 + time * .25) * .6 + n2(vSea.xz * .31 - time * .35) * .4;
    diffuseColor.rgb = mix(shallow, deep, smoothstep(.1, 5.5, down + swell * .8));
    float line = down + (swell - .5) * .7 + sin(time * .8 + vSea.x * .05) * .14;
    float foam = smoothstep(.55, .2, line) + smoothstep(.13, .0, abs(line - 1.05)) * .4;
    foam += smoothstep(.79, .87, n2(vSea.xz * .55 + vec2(time * .2, -time * .14)) * .5 + swell * .5) * .5 * smoothstep(1., 4., down);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), clamp(foam, 0., 1.) * .85);
    diffuseColor.a = mix(.72, 1., smoothstep(0., 2.6, down));`,
  normal: `#include <normal_fragment_maps>
    float near = 1. / (1. + length(vViewPosition) * .012);
    vec2 w1 = vSea.xz * .42 + time * vec2(.36, .22), w2 = vSea.xz * 1.15 - time * vec2(.3, .5);
    vec3 wave = vec3(n2(w1) - n2(w1 + vec2(.7, 0.)) + (n2(w2) - n2(w2 + vec2(.6, 0.))) * .5, 0., n2(w1) - n2(w1 + vec2(0., .7)) + (n2(w2) - n2(w2 + vec2(0., .6))) * .5) * .34 * near;
    normal = normalize(normal + (viewMatrix * vec4(wave, 0.)).xyz);`,
}
type Mover = { kind: string; x: number; y: number; z: number; yaw: number; seed: number }
const m4 = new T.Matrix4(),
  q4 = new T.Quaternion(),
  e4 = new T.Euler(),
  v4 = new T.Vector3(),
  k4 = new T.Vector3(1, 1, 1)
const pseudo = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}
export class Land {
  group = new T.Group()
  finishes = new Finishes()
  road: Road
  course?: Course
  private theme?: Theme
  private ground: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private sea: T.Mesh
  private map: T.DataTexture
  private sheets: { value: T.Color }[]
  private leaf = animate(
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
    'leaf',
    sway('.0045'),
  )
  private blade = animate(
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: T.DoubleSide }),
    'blade',
    sway('.35'),
  )
  private cloth = animate(
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }),
    'cloth',
    'float w = position.x; transformed.z += sin(w * 3.4 - time * 7. + place.x) * .17 * w; transformed.y += sin(w * 2.2 - time * 5.) * .05 * w;',
  )
  private folk = animate(
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    'folk',
    `float seed = fract(sin(dot(place.xz, vec2(12.9898, 78.233))) * 43758.5453);
     vec3 off = place - hot; float mood = clamp(cheer * .4 + exp(-dot(off, off) / 1700.) * (.6 + cheer), 0., 1.4);
     float beat = time * (5. + seed * 3.) + seed * 6.28;
     transformed.y += abs(sin(beat)) * .42 * mood;
     transformed.x += sin(beat * .5) * .07 * mood;
     if (abs(position.x) > .36) transformed.y += mood * .3;`,
  )
  private life: { mesh: T.InstancedMesh; list: Mover[]; kind: string; pivot?: [number, number, number] }[] =
    []
  private kept: T.Object3D[] = []
  constructor(readonly w: World) {
    w.scene.add(this.group)
    this.road = new Road(this.group, this.finishes)
    const g = new T.BufferGeometry(),
      n = landSize * landSize
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3))
    const index: number[] = []
    for (let j = 0; j < landSize - 1; j++)
      for (let i = 0; i < landSize - 1; i++) {
        const a = j * landSize + i
        index.push(a, a + landSize, a + 1, a + 1, a + landSize, a + landSize + 1)
      }
    g.setIndex(index)
    this.ground = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }))
    this.grain(this.ground.material)
    this.ground.receiveShadow = true
    this.ground.frustumCulled = false
    this.map = new T.DataTexture(new Uint16Array(n), landSize, landSize, T.RedFormat, T.HalfFloatType)
    this.map.minFilter = this.map.magFilter = T.LinearFilter
    const wet = new T.MeshStandardMaterial({
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        envMapIntensity: 1.4,
      }),
      sheets = (this.sheets = [{ value: new T.Color() }, { value: new T.Color() }])
    wet.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        ground: { value: this.map },
        time: shared.time,
        shallow: sheets[0],
        deep: sheets[1],
      })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.)).xyz;',
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + seaCode.head)
        .replace('#include <color_fragment>', seaCode.color)
        .replace('#include <normal_fragment_maps>', seaCode.normal)
    }
    this.sea = new T.Mesh(new T.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), wet)
    this.sea.position.y = water
    this.sea.receiveShadow = true
    this.sea.renderOrder = 2
    this.group.add(this.ground, this.sea)
  }
  // Fine grass strokes and earth grain close to the camera, broad patches far away.
  private grain(m: T.MeshStandardMaterial) {
    m.customProgramCacheKey = () => 'pista-ground'
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLand;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vLand;
          float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1)), f.x), f.y); }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float dist = length(vViewPosition), fine = 1. - smoothstep(12., 70., dist);
          float g1 = n2(vLand.xz * .16), g2 = n2(vLand.xz * vec2(2.4, 2.1)), g3 = n2(vLand.xz * vec2(9., 7.));
          diffuseColor.rgb *= .9 + g1 * .2 + (g2 - .5) * .16 * (1. - smoothstep(60., 220., dist)) + (g3 - .5) * .24 * fine;`,
        )
    }
  }
  // Full rebuild for a course.
  set(c: Course, owner: (id: string) => number | undefined = () => undefined) {
    this.course = c
    const theme = c.data.theme
    if (theme !== this.theme) this.mood(theme)
    this.theme = theme
    this.shape(c)
    this.road.set(c, owner)
    for (const o of this.kept) {
      o.removeFromParent()
      if (o instanceof T.InstancedMesh) {
        o.geometry.dispose()
        o.dispose()
      }
    }
    this.kept = []
    this.life = []
    this.woods(c)
    this.meadow(c)
    this.landmarks(c)
  }
  // Sky, sun and fog of a theme. Also used when the camera returns from the workshop.
  mood(theme: Theme) {
    const o = palettes[theme],
      { w } = this
    w.sky(o.sky.horizon, o.fog[1], o.fog[0], o.sky)
    w.relight(...o.sun)
    w.light.color.setHex(o.light)
    w.light.intensity = o.power
    w.hemi.color.setHex(o.hemi[0])
    w.hemi.groundColor.setHex(o.hemi[1])
    w.hemi.intensity = o.hemi[2]
    w.look.exposure = o.exposure
    this.sheets[0].value.setHex(o.sea[0])
    this.sheets[1].value.setHex(o.sea[1])
  }
  private shape(c: Course) {
    const { land } = c,
      g = this.ground.geometry,
      o = palettes[c.data.theme],
      p = g.getAttribute('position') as T.BufferAttribute,
      n = g.getAttribute('normal') as T.BufferAttribute,
      k = g.getAttribute('color') as T.BufferAttribute,
      data = this.map.image.data as unknown as Uint16Array
    const [a, b, dry] = o.grass.map((v) => new T.Color(v)),
      [r1, r2] = o.rock.map((v) => new T.Color(v)),
      sand = new T.Color(o.sand),
      snow = new T.Color(0xf6fbff),
      t = new T.Color()
    const step = (x: number, lo: number, hi: number) => T.MathUtils.smoothstep(x, lo, hi)
    for (let j = 0; j < landSize; j++)
      for (let i = 0; i < landSize; i++) {
        const q = j * landSize + i,
          y = land[q],
          x = i * landStep - reach,
          z = j * landStep - reach
        data[q] = T.DataUtils.toHalfFloat(y)
        p.setXYZ(q, x, y, z)
        const l = land[j * landSize + Math.max(0, i - 1)],
          r = land[j * landSize + Math.min(landSize - 1, i + 1)],
          u = land[Math.max(0, j - 1) * landSize + i],
          d = land[Math.min(landSize - 1, j + 1) * landSize + i]
        const nx = l - r,
          nz = u - d,
          ny = landStep * 2,
          len = Math.hypot(nx, ny, nz)
        n.setXYZ(q, nx / len, ny / len, nz / len)
        const steep = ny / len,
          spots = noise(x / 23, z / 23, 5),
          fine = noise(x / 9, z / 9, 8)
        t.copy(a)
          .lerp(b, step(spots, 0.25, 0.75))
          .lerp(dry, step(noise(x / 52, z / 52, 9) + fine * 0.2, 0.62, 0.95) * 0.75)
        t.lerp(r1, step(1 - steep, 0.1, 0.2)).lerp(r2, step(1 - steep, 0.2, 0.36) * 0.8)
        if (y > o.snow && o.snow > 0) t.lerp(snow, step(y - o.snow, 0, 3))
        t.lerp(sand, step(water + 1.5 + fine * 0.8 - y, 0, 0.8))
        k.setXYZ(q, t.r, t.g, t.b)
      }
    p.needsUpdate = n.needsUpdate = k.needsUpdate = this.map.needsUpdate = true
  }
  private crop(bag: Bag, material: T.Material, list: { m: T.Matrix4; c?: T.Color }[], cast: boolean) {
    if (!list.length) return
    const mesh = new T.InstancedMesh(bag.build(), material, list.length)
    list.forEach((o, i) => {
      mesh.setMatrixAt(i, o.m)
      if (o.c) mesh.setColorAt(i, o.c)
    })
    mesh.castShadow = cast
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    this.group.add(mesh)
    this.kept.push(mesh)
    return mesh
  }
  private woods(c: Course) {
    const bags = treesOf(c.data.theme),
      cells = new Map<string, { m: T.Matrix4; c: T.Color }[]>(),
      tint = new T.Color()
    const groves = c.data.decor
      .filter((d) => decorKinds[d.k].id === 'grove')
      .flatMap((d) =>
        grove.map(([dx, dz, kind, turn, big]) => {
          const x = (d.x - size + 0.5) * (cell / 2) + dx,
            z = (d.z - size + 0.5) * (cell / 2) + dz
          return { x, y: landAt(c, x, z), z, kind, turn, size: big }
        }),
      )
    for (const t of [...c.trees, ...groves]) {
      const key = t.kind + '/' + Math.floor((t.x + reach) / 240) + ',' + Math.floor((t.z + reach) / 240),
        f = 0.86 + pseudo(t.x + t.z) * 0.26
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push({
        m: new T.Matrix4().compose(
          v4.set(t.x, t.y - 0.15, t.z),
          q4.setFromEuler(e4.set(0, t.turn, 0)),
          k4.setScalar(t.size),
        ),
        c: tint.setRGB(f, f * (0.96 + pseudo(t.z) * 0.08), f * 0.97).clone(),
      })
    }
    for (const [key, list] of cells) this.crop(bags[Number(key[0])], this.leaf, list, true)
  }
  private meadow(c: Course) {
    const o = palettes[c.data.theme],
      cells = new Map<string, { m: T.Matrix4; c: T.Color }[]>(),
      a = new T.Color(o.tuft[0]),
      b = new T.Color(o.tuft[1])
    const near = c.way.filter((_, i) => i % 2 === 0)
    for (let i = 0; i < 13000; i++) {
      // Most of the detail goes where the cars are.
      const w = near.length && i % 4 ? near[Math.floor(pseudo(i) * near.length)] : undefined,
        x = w ? w.x + (pseudo(i + 0.3) - 0.5) * 54 : (pseudo(i + 0.1) - 0.5) * reach * 1.7,
        z = w ? w.z + (pseudo(i + 0.6) - 0.5) * 54 : (pseudo(i + 0.7) - 0.5) * reach * 1.7,
        y = landAt(c, x, z)
      if (y < water + 1.7 || Math.abs(x) > reach || Math.abs(z) > reach || !clear(c, x, z, 0.9)) continue
      const bloom = i % 9 === 0,
        key = (bloom ? 'f' : 't') + Math.floor((x + reach) / 180) + ',' + Math.floor((z + reach) / 180),
        s = (bloom ? 1 : 0.72) * (0.6 + pseudo(i + 0.9) ** 2 * 1)
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push({
        m: new T.Matrix4().compose(v4.set(x, y - 0.04, z), q4.setFromEuler(e4.set(0, i, 0)), k4.setScalar(s)),
        c: bloom
          ? new T.Color(o.flower[Math.floor(noise(x / 14, z / 14, 3) * o.flower.length * 0.999)])
          : a.clone().lerp(b, pseudo(i + 0.5)),
      })
    }
    for (const [key, list] of cells) this.crop(key[0] === 'f' ? flower() : tuft(), this.blade, list, false)
  }
  private landmarks(c: Course) {
    const { theme } = c.data,
      spots = new Map<string, Mover[]>()
    const add = (kind: string, m: Mover) => {
      if (!spots.has(kind)) spots.set(kind, [])
      spots.get(kind)!.push(m)
    }
    for (const d of c.data.decor) {
      const { id } = decorKinds[d.k]
      if (id === 'grove') continue
      const x = (d.x - size + 0.5) * (cell / 2),
        z = (d.z - size + 0.5) * (cell / 2),
        land = landAt(c, x, z)
      add(id, {
        kind: id,
        x,
        y:
          id === 'balloon'
            ? Math.max(water, land) + 13 + pseudo(d.x) * 9
            : id === 'duck'
              ? Math.max(land, water - 0.5)
              : land,
        z,
        yaw: (d.r * Math.PI) / 2,
        seed: pseudo(d.x * 3 + d.z),
      })
    }
    for (const [kind, list] of spots) {
      const model = landmark(kind, theme)
      for (const [part, moving] of [
        [model.still, false],
        [model.moving, true],
      ] as const)
        for (const [f, bag] of Object.entries(part ?? {}) as [Finish, Bag][]) {
          if (bag.empty) continue
          const mesh = this.crop(
            bag,
            this.finishes.list[f],
            list.map((o) => ({ m: this.at(o) })),
            f !== 'glow',
          )
          if (mesh && moving) {
            mesh.frustumCulled = false
            this.life.push({ mesh, list, kind, pivot: model.pivot })
          }
        }
      if (kind === 'stand') this.crowd(list)
      if (kind === 'flags') this.bunting(list)
    }
    // Boats and gulls circle the island.
    const fleet = Array.from({ length: 5 }, (_, i) => ({
        kind: 'boat',
        x: 0,
        y: water,
        z: 0,
        yaw: 0,
        seed: pseudo(i + 3),
      })),
      flock = Array.from({ length: 16 }, (_, i) => ({
        kind: 'gull',
        x: (pseudo(i >> 2) - 0.5) * 380,
        y: 26 + (i % 4) * 2 + pseudo(i) * 5,
        z: (pseudo((i >> 2) + 9) - 0.5) * 380,
        yaw: 0,
        seed: pseudo(i + 11),
      }))
    for (const [bag, list, kind] of [
      [boat(), fleet, 'boat'],
      [gull(), flock, 'gull'],
    ] as const) {
      const mesh = this.crop(
        bag,
        this.finishes.list.matte,
        list.map((o) => ({ m: this.at(o) })),
        false,
      )!
      mesh.frustumCulled = false
      this.life.push({ mesh, list: [...list], kind })
    }
  }
  private at(o: Mover, up = 0) {
    return new T.Matrix4().compose(
      v4.set(o.x, o.y + up, o.z),
      q4.setFromEuler(e4.set(0, o.yaw, 0)),
      k4.setScalar(1),
    )
  }
  private crowd(list: Mover[]) {
    const { body, head } = person(),
      shirts = [0xf0452c, 0xffc52e, 0x2b74e8, 0x25a7a0, 0xfdf6e6, 0xf25f9c, 0x7ccf3b, 0xff8a1f],
      skins = [0xf6cfa8, 0xd9a070, 0xa86d45, 0x6f452c, 0xf0bf98],
      a: { m: T.Matrix4; c: T.Color }[] = [],
      b: { m: T.Matrix4; c: T.Color }[] = []
    list.forEach((o, n) =>
      seats.forEach(([x, y, z], i) => {
        const m = this.at(o).multiply(m4.makeTranslation(x, y - 0.12, z).clone())
        a.push({ m, c: new T.Color(shirts[Math.floor(pseudo(n * 97 + i) * shirts.length)]) })
        b.push({ m, c: new T.Color(skins[Math.floor(pseudo(n * 53 + i * 3) * skins.length)]) })
      }),
    )
    this.crop(body, this.folk, a, false)
    this.crop(head, this.folk, b, false)
  }
  private bunting(list: Mover[]) {
    const tones = [0xf0452c, 0xffc52e, 0x25a7a0, 0xfdf6e6, 0x2b74e8],
      out: { m: T.Matrix4; c: T.Color }[] = []
    for (const o of list)
      for (let i = 0; i < 5; i++)
        out.push({
          m: this.at(o).multiply(new T.Matrix4().makeTranslation(-6 + i * 3, 4.8, 0)),
          c: new T.Color(tones[i]),
        })
    this.crop(pennant(), this.cloth, out, true)
  }
  update(t: number, hot?: { x: number; y: number; z: number }, cheer = 0.25) {
    shared.time.value = t
    shared.cheer.value = cheer
    if (hot) shared.hot.value.set(hot.x, hot.y, hot.z)
    else shared.hot.value.set(0, -999, 0)
    for (const { mesh, list, kind, pivot } of this.life) {
      list.forEach((o, i) => {
        if (kind === 'balloon')
          m4.compose(
            v4.set(o.x + Math.sin(t * 0.1 + o.seed * 9) * 3, o.y + Math.sin(t * 0.4 + o.seed * 6) * 1.6, o.z),
            q4.setFromEuler(e4.set(Math.sin(t * 0.5 + o.seed) * 0.03, t * 0.08 + o.seed * 6, 0)),
            k4.setScalar(1.5),
          )
        else if (kind === 'windmill') {
          m4.copy(this.at(o))
            .multiply(new T.Matrix4().makeTranslation(...pivot!))
            .multiply(new T.Matrix4().makeRotationZ(t * 0.7 + o.seed * 6))
        } else if (kind === 'duck')
          m4.compose(
            v4.set(o.x, o.y + (o.y < water ? Math.sin(t + o.seed * 6) * 0.2 : 0), o.z),
            q4.setFromEuler(e4.set(0, o.yaw, Math.sin(t * 0.9 + o.seed * 6) * 0.03)),
            k4.setScalar(1),
          )
        else if (kind === 'boat') {
          const a = o.seed * 6.28 + t * 0.012,
            r = 390 + o.seed * 130
          m4.compose(
            v4.set(Math.cos(a) * r, water + Math.sin(t + i) * 0.2, Math.sin(a) * r),
            q4.setFromEuler(e4.set(0, -a, Math.sin(t * 0.8 + i) * 0.06)),
            k4.setScalar(2.4),
          )
        } else {
          const a = t * 0.24 + o.seed * 0.8 + i,
            r = 26 + o.seed * 20
          m4.compose(
            v4.set(o.x + Math.cos(a) * r, o.y + Math.sin(t * 0.6 + i) * 2, o.z + Math.sin(a) * r),
            q4.setFromEuler(e4.set(0, -a, -0.35)),
            k4.set(1, 1 + Math.sin(t * 7 + i * 2) * 1.6, 1),
          )
        }
        mesh.setMatrixAt(i, m4)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
