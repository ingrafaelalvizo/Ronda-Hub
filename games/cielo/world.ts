// Everything that is scenery: sea, land, clouds, bases and weather.
import * as T from 'three'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { patch } from '../common/render'
import { archipelago, grid, heightAt, heights, noise, theatre } from './track'

const waterShader = `
varying vec3 at; uniform float time, lava; uniform vec3 deep, shallow, mist, sunDir, glare, eye; uniform sampler2D ground; uniform vec2 fog;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float waves(vec2 p){ return noise(p + time * .5) * .55 + noise(p * 2.3 - time * vec2(.6,.3)) * .3 + noise(p * 5.1 + time * .8) * .15; }
void main(){
  vec3 view = eye - at; float d = length(view); view /= d;
  vec2 p = at.xz * .055; float e = .12, calm = clamp(1. - d / 1300., .1, 1.);
  float h = waves(p); vec3 n = normalize(vec3((h - waves(p + vec2(e,0))) * 1.7 * calm, 1., (h - waves(p + vec2(0,e))) * 1.7 * calm));
  float level = texture2D(ground, at.xz / ${(grid.half * 2).toFixed(1)} + .5).r * 24. - 12.;
  float shore = smoothstep(-11., 0., level);
  vec3 c = mix(deep, shallow, shore * shore);
  c *= .8 + .4 * noise(at.xz * .004 + time * .01);
  float fresnel = pow(1. - max(dot(view, n), 0.), 4.);
  c = mix(c, mist, fresnel * .62);
  c += glare * (pow(max(dot(reflect(-view, n), sunDir), 0.), 180.) * 2.6 + pow(max(dot(reflect(-view, n), sunDir), 0.), 14.) * .16);
  float foam = smoothstep(.62, .8, noise(at.xz * .35 + time * .4) * .5 + shore * .62 + sin(level * 2.2 + time * 1.5) * .1) * step(-3.6, level);
  foam += smoothstep(.72, .8, h) * .3 * calm;
  c = mix(c, vec3(.92, .97, 1.), clamp(foam, 0., 1.) * .8);
  float inside = lava * (1. - smoothstep(520., 545., length(at.xz)));
  if (inside > 0.) {
    vec2 q = at.xz * .021 + vec2(noise(at.xz * .02 + time * .05), noise(at.xz * .02 + 9. - time * .04)) * 1.6;
    float crack = abs(noise(q) - .5) * 2. , fine = abs(noise(q * 3.1 + 4.) - .5) * 2.;
    float hot = pow(1. - crack, 9.) + pow(1. - fine, 14.) * .4 + shore * shore * .5;
    vec3 rock = vec3(.045, .028, .03) * (.6 + noise(at.xz * .3));
    c = mix(c, rock + vec3(2.6, .62, .08) * hot * (.8 + .3 * sin(time * .8 + at.x * .01)), inside);
  }
  gl_FragColor = vec4(mix(c, mist, smoothstep(fog.x, fog.y, d)), 1.);
}`
function puff() {
  const c = document.createElement('canvas'),
    s = (c.width = c.height = 128),
    g = c.getContext('2d')!,
    r = rng(8)
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * 36,
      q = 11 + r() * 17,
      x = s / 2 + Math.cos(a) * d,
      y = s / 2 + Math.sin(a) * d * 0.8,
      f = g.createRadialGradient(x, y, 0, x, y, q)
    f.addColorStop(0, 'rgba(255,255,255,.3)')
    f.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = f
    g.fillRect(0, 0, s, s)
  }
  return new T.CanvasTexture(c)
}
export function world(w: World, sunset: boolean) {
  const land = archipelago(sunset),
    place = theatre(sunset),
    field = heights(land),
    { n: N, cell, half } = grid,
    random = rng(44)
  const horizon = sunset ? 0xe08a5e : 0xb5dcef
  w.sky(horizon, 2300, 260, {
    top: sunset ? 0x33294f : 0x2468b4,
    clouds: sunset ? 0.35 : 0.42,
    sun: sunset ? 0xffb36b : 0xfff3d2,
    haze: 1.2,
  })
  w.light.color.setHex(sunset ? 0xffb07a : 0xfff0d8)
  w.light.intensity = sunset ? 3.1 : 3.4
  w.hemi.color.setHex(sunset ? 0xb58fae : 0xcfe6ff)
  w.hemi.groundColor.setHex(sunset ? 0x7a3420 : 0x5f8f8c)
  w.hemi.intensity = sunset ? 1.9 : 1.05
  w.sunDir = new T.Vector3(sunset ? -0.75 : -0.5, sunset ? 0.33 : 0.62, -0.62).normalize()

  // Water
  const depth = new Uint8Array(N * N)
  for (let i = 0; i < depth.length; i++) depth[i] = Math.max(0, Math.min(255, ((field[i] + 12) / 24) * 255))
  const ground = new T.DataTexture(depth, N, N, T.RedFormat)
  ground.magFilter = ground.minFilter = T.LinearFilter
  ground.unpackAlignment = 1
  ground.needsUpdate = true
  const water = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      lava: { value: +sunset },
      ground: { value: ground },
      eye: { value: w.camera.position },
      deep: { value: new T.Color(sunset ? 0x2a2f52 : 0x0b5686) },
      shallow: { value: new T.Color(sunset ? 0x6c5a6e : 0x35c3bd) },
      mist: { value: new T.Color(horizon) },
      sunDir: { value: w.sunDir },
      glare: { value: new T.Color(w.light.color) },
      fog: { value: new T.Vector2(260, 2300) },
    },
    vertexShader:
      'varying vec3 at; void main(){ at = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }',
    fragmentShader: waterShader,
  })
  const sea = new T.Mesh(new T.PlaneGeometry(9600, 9600).rotateX(-Math.PI / 2), water)
  sea.frustumCulled = false
  w.scene.add(sea)

  // Land, split in tiles for culling
  const material = patch2(sunset),
    tile = 40,
    ink = new T.Color(),
    tint = (h: number, slope: number, x: number, z: number) => {
      const v = noise(x / 26, z / 26, 4)
      if (sunset) {
        ink.setHex(slope > 0.62 ? 0x6a5558 : h > 120 ? 0x8f7063 : 0x7a6060)
        if (slope < 0.35 && h > 10) ink.lerp(new T.Color(0x8b6f5c), 0.55 * v)
        const lava = Math.max(0, 1 - h / 26) * (Math.hypot(x, z) < 540 ? 1 : 0)
        return ink.lerp(new T.Color(0xc2481b), lava * 0.55).offsetHSL(0, 0, (v - 0.5) * 0.07)
      }
      if (h < 4.5) ink.setHex(0xe8d7a6)
      else if (slope > 0.75) ink.setHex(0xa39a88).lerp(new T.Color(0x7f7466), v)
      else if (h > 165) ink.setHex(0x8d8377)
      else ink.setHex(0x5f9a45).lerp(new T.Color(0x2f6f3c), v * 0.9)
      return ink.offsetHSL(0, 0, (v - 0.5) * 0.08)
    }
  for (let tz = 0; tz < N - 1; tz += tile)
    for (let tx = 0; tx < N - 1; tx += tile) {
      const pos: number[] = [],
        col: number[] = [],
        nor: number[] = [],
        idx: number[] = [],
        ids = new Map<number, number>()
      const vertex = (i: number, j: number) => {
        const k = j * N + i
        let id = ids.get(k)
        if (id !== undefined) return id
        id = pos.length / 3
        ids.set(k, id)
        const x = i * cell - half,
          z = j * cell - half,
          h = field[k]
        const gx = (field[k + (i < N - 1 ? 1 : 0)] - field[k - (i ? 1 : 0)]) / (2 * cell),
          gz = (field[k + (j < N - 1 ? N : 0)] - field[k - (j ? N : 0)]) / (2 * cell),
          l = Math.hypot(gx, 1, gz)
        pos.push(x, h, z)
        nor.push(-gx / l, 1 / l, -gz / l)
        const c = tint(h, Math.hypot(gx, gz), x, z)
        col.push(c.r, c.g, c.b)
        return id
      }
      for (let j = tz; j < Math.min(N - 1, tz + tile); j++)
        for (let i = tx; i < Math.min(N - 1, tx + tile); i++) {
          const k = j * N + i
          if (Math.max(field[k], field[k + 1], field[k + N], field[k + N + 1]) < -2) continue
          const a = vertex(i, j),
            b = vertex(i + 1, j),
            c = vertex(i, j + 1),
            d = vertex(i + 1, j + 1)
          idx.push(a, c, b, b, c, d)
        }
      if (!idx.length) continue
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
      g.setIndex(idx)
      const m = new T.Mesh(g, material)
      m.receiveShadow = m.castShadow = true
      w.scene.add(m)
    }

  // Trees and villages follow the height field
  const slopeAt = (x: number, z: number) =>
    Math.hypot(
      heightAt(land, x + 5, z) - heightAt(land, x - 5, z),
      heightAt(land, x, z + 5) - heightAt(land, x, z - 5),
    ) / 10
  const crowns = new Map<number, T.Matrix4[]>(),
    m4 = new T.Matrix4(),
    q4 = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0)
  land.forEach((o, n) => {
    if (sunset && o.kind !== 'hills') return
    const list: T.Matrix4[] = []
    for (let i = 0; i < 1100; i++) {
      const a = random() * 6.28,
        d = Math.sqrt(random()) * o.size,
        x = o.x + Math.sin(a) * d,
        z = o.z + Math.cos(a) * d,
        h = heightAt(land, x, z),
        s = 3.4 + random() * 4.4
      if (h < 5 || h > 150 || slopeAt(x, z) > 0.75 || noise(x / 40, z / 40, 9) < 0.42) continue
      list.push(
        m4
          .compose(
            new T.Vector3(x, h + s * 0.55, z),
            q4.setFromAxisAngle(up, a * 7),
            new T.Vector3(s, s * 1.5, s),
          )
          .clone(),
      )
    }
    crowns.set(n, list)
    if (o.kind !== 'hills' && o.kind !== 'atoll') return
    for (let i = 0, placed = 0; i < 260 && placed < (o.kind === 'hills' ? 34 : 9); i++) {
      const a = 1 + random() * 1.6,
        d = o.size * (0.55 + random() * 0.4),
        x = o.x + Math.sin(a) * d,
        z = o.z + Math.cos(a) * d,
        h = heightAt(land, x, z)
      if (h < 4 || h > 34 || slopeAt(x, z) > 0.45) continue
      placed++
      const g = w.group(w.terrain, x, h, z),
        tall = 4 + random() * 4
      g.rotation.y = Math.floor(random() * 4) * 0.8
      w.part(g, [0xf4ede0, 0xf0d9b8, 0xe9e4dd][placed % 3], 0, tall / 2 - 1, 0, 7, tall + 2, 6)
      const roof = w.part(
        g,
        sunset ? 0x6d4036 : [0xd0613f, 0xc2543c, 0x3d7ea0][placed % 3],
        0,
        tall + 1.4,
        0,
        9,
        3.4,
        8,
        'cone',
      )
      roof.rotation.y = 0.39
      w.part(g, 0xffd890, 0, tall * 0.45, 3.05, 1.2, 1.4, 0.1, 'box', { glow: sunset ? 3 : 0.4 })
    }
  })
  const crown = new T.IcosahedronGeometry(0.5, 1),
    leaf = new T.MeshStandardMaterial({
      color: sunset ? 0x5a4636 : 0x3f8746,
      roughness: 0.9,
      flatShading: true,
    })
  for (const list of crowns.values()) {
    if (!list.length) continue
    const m = new T.InstancedMesh(crown, leaf, list.length)
    list.forEach((v, i) => {
      m.setMatrixAt(i, v)
      m.setColorAt(i, ink.setHSL(0.02 * (i % 3), 0.1, 0.72 + (i % 7) * 0.05))
    })
    m.computeBoundingSphere()
    w.scene.add(m)
  }

  // Rock arches: a lumpy tube along the same arc as the collision capsules
  const rock = new T.MeshStandardMaterial({
    color: sunset ? 0x4a383a : 0xa59b89,
    roughness: 0.95,
    flatShading: true,
  })
  for (const a of place.arches) {
    const g = new T.TorusGeometry(a.r, a.tube, 12, 26, Math.PI * 1.06),
      p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        t = Math.atan2(y, x),
        cx = Math.cos(t) * a.r,
        cy = Math.sin(t) * a.r,
        k = 0.78 + 0.5 * noise(x / 7 + 40, y / 7 + z / 6 + 40, 2)
      p.setXYZ(i, cx + (x - cx) * k, cy * 1.15 + (y - cy) * k, z * k)
    }
    g.computeVertexNormals()
    const m = w.mesh(w.scene, g, rock)
    m.position.set(a.x, a.base, a.z)
    m.rotation.y = a.yaw
  }
  const spinners: T.Object3D[] = [],
    floats: T.Object3D[] = []
  for (const t of place.turbines) {
    w.part(w.terrain, 0xf3f5f4, t.x, t.h / 2 - 2, t.z, 3, t.h + 4, 3, 'tube')
    w.part(w.terrain, 0xffc83d, t.x, 1.5, t.z, 6, 5, 6, 'tube')
    w.part(w.terrain, 0xf3f5f4, t.x, t.h, t.z + 1, 3, 3, 7)
    const hub = w.group(w.scene, t.x, t.h, t.z + 5)
    for (let i = 0; i < 3; i++) {
      const arm = w.group(hub)
      arm.rotation.z = (i * Math.PI * 2) / 3
      w.part(arm, 0xf7f8f7, 0, 13, 0, 1.7, 26, 0.4)
      w.part(arm, 0xe2543c, 0, 24, 0, 1.75, 4, 0.42)
    }
    spinners.push(hub)
  }
  for (const d of place.depots) {
    const g = w.group(w.scene, d.x, 0, d.z)
    g.rotation.y = d.yaw
    if (d.kind === 'carrier') {
      w.part(g, 0x53616d, 0, 2, 0, 24, 13, 158)
      w.part(g, 0x3e4a55, 0, 9, 0, 40, 2, 166)
      w.part(g, 0x5d6a75, 12, 9, 12, 26, 2, 70)
      for (let i = -7; i <= 7; i++) w.part(g, 0xf4f0dc, -4, 10.05, i * 10.5, 0.7, 0.1, 5)
      for (const x of [-16, 9]) w.part(g, 0xffc642, x, 10.05, 0, 0.5, 0.1, 150)
      w.part(g, 0x6d7a86, -14, 17, -8, 8, 15, 24)
      w.part(g, 0x7d8a95, -14, 27, -10, 6, 7, 13)
      w.part(g, 0x11202c, -14, 28, -16.6, 5.4, 2, 0.3, 'box', { rough: 0.1 })
      w.part(g, 0xaab4bc, -14, 37, -8, 0.8, 16, 0.8, 'tube')
      const dish = w.part(g, 0xd9dfe2, -14, 42, -8, 8, 3, 0.6)
      spinners.push(dish)
      dish.userData.flat = true
      for (let i = 0; i < 5; i++) {
        w.part(g, [0xd86a3c, 0x3f82b8, 0x6a7d74][i % 3], 13, 11, 34 + i * 9 - 60, 3, 1.4, 8)
        w.part(g, 0xb8c2ca, 13, 10.9, 36 + i * 9 - 60, 9, 0.3, 3)
      }
    } else {
      const ship = w.group(g, 0, d.y + 34, 0)
      const skin = w.mesh(ship, new T.CapsuleGeometry(15, 66, 8, 28).rotateX(Math.PI / 2), 0xd9a066, {
        rough: 0.6,
        detail: 0.5,
      })
      skin.scale.y = 0.95
      for (let i = -3; i <= 3; i++) {
        const band = w.mesh(ship, new T.TorusGeometry(15.1, 0.35, 6, 40), 0x7c3f2c)
        band.position.z = i * 11
      }
      for (const r of [0, 1.57, 3.14, 4.71]) {
        const fin = w.group(ship, 0, 0, 40)
        fin.rotation.z = r
        w.part(fin, 0xa8452e, 0, 12, 0, 0.8, 16, 14)
      }
      w.part(ship, 0x54382e, 0, -19, 2, 9, 7, 34)
      w.part(ship, 0xffd58a, 0, -18.4, 2, 9.2, 1.6, 30, 'box', { glow: 2.4 })
      for (const x of [-1, 1]) {
        w.part(ship, 0x3b3f46, x * 12, -15, 12, 3, 3, 9, 'tube').rotation.x = Math.PI / 2
        const prop = w.part(ship, 0x1f2329, x * 12, -15, 18, 9, 0.8, 0.3)
        spinners.push(prop)
      }
      floats.push(ship)
      ship.userData.y = d.y + 34
    }
    // Beacon ring marks the service zone.
    const halo = w.mesh(
      w.scene,
      new T.TorusGeometry(d.r * 0.55, 0.5, 6, 60),
      new T.MeshBasicMaterial({ color: 0x5dffc4, transparent: true, opacity: 0.4, depthWrite: false }),
    )
    halo.castShadow = halo.receiveShadow = false
    halo.position.set(d.x, d.y + (d.kind === 'carrier' ? 14 : -4), d.z)
    halo.rotation.x = Math.PI / 2
  }

  // Clouds: sorted soft sprites. The server uses the same volumes to hide jets.
  type Puff = {
    x: number
    y: number
    z: number
    s: number
    shade: number
    d: number
    storm: boolean
    turn: number
  }
  const puffs: Puff[] = []
  for (const c of place.clouds) {
    const many = c.storm ? 15 : 13
    for (let i = 0; i < many; i++) {
      const a = i * 2.4 + c.seed,
        d = Math.sqrt((i + 0.3) / many) * c.r * 0.8,
        y = (random() - 0.35) * c.r * (c.storm ? 0.9 : 0.42)
      puffs.push({
        x: c.x + Math.sin(a) * d,
        y: c.y + y * (1 - d / c.r / 1.6),
        z: c.z + Math.cos(a) * d,
        s: c.r * (0.75 + random() * 0.55) * (1 - (d / c.r) * 0.35),
        shade: 0.5 + y / c.r / 0.7,
        d: 0,
        storm: c.storm,
        turn: random() * 6.28,
      })
    }
  }
  const quad = new T.PlaneGeometry(1, 1),
    cg = new T.InstancedBufferGeometry()
  cg.setAttribute('position', quad.getAttribute('position'))
  cg.setAttribute('uv', quad.getAttribute('uv'))
  cg.setIndex(quad.index)
  const spot = new T.InstancedBufferAttribute(new Float32Array(puffs.length * 4), 4),
    look = new T.InstancedBufferAttribute(new Float32Array(puffs.length * 3), 3)
  cg.setAttribute('spot', spot)
  cg.setAttribute('look', look)
  cg.instanceCount = puffs.length
  const cloudMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      map: { value: puff() },
      lit: { value: new T.Color(sunset ? 0xffb98a : 0xffffff) },
      dim: { value: new T.Color(sunset ? 0x5e4350 : 0x9db6cc) },
      mist: { value: new T.Color(horizon) },
      storm: { value: new T.Color(0x46525f) },
      flash: { value: 0 },
    },
    vertexShader: `attribute vec4 spot; attribute vec3 look; varying vec2 u; varying vec3 k; varying float d;
      void main(){ vec4 v = viewMatrix * vec4(spot.xyz, 1.); float s = sin(look.y), c = cos(look.y); v.xy += mat2(c, s, -s, c) * position.xy * spot.w * 1.7; d = -v.z; u = uv; k = look;
      vec2 r = mat2(c, s, -s, c) * position.xy; k.y = r.y; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 u; varying vec3 k; varying float d; uniform sampler2D map; uniform vec3 lit, dim, mist, storm; uniform float flash;
      void main(){ float a = texture2D(map, u).a; vec3 c = mix(dim, lit, clamp(k.x * .75 + k.y * 1.1 + .22, 0., 1.)); c = mix(c, storm + flash * vec3(1.6, 1.8, 2.4), k.z);
      c = mix(c, mist, smoothstep(300., 2300., d) * .75); gl_FragColor = vec4(c, a * .82 * smoothstep(4., 60., d)); }`,
  })
  const clouds = new T.Mesh(cg, cloudMaterial)
  clouds.frustumCulled = false
  clouds.renderOrder = 40
  w.scene.add(clouds)
  let tick = 0,
    next = 5
  const volcano = land.find((o) => o.kind === 'cone')!
  const bolt = new T.Line(
    new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(42), 3)),
    new T.LineBasicMaterial({ color: new T.Color(4, 5, 8) }),
  )
  bolt.visible = bolt.frustumCulled = false
  w.scene.add(bolt)
  return (dt: number, t: number) => {
    water.uniforms.time.value = t
    spinners.forEach((s, i) => (s.userData.flat ? (s.rotation.y = t * 1.4) : (s.rotation.z = t * 1.6 + i)))
    for (const s of floats) s.position.y = s.userData.y + Math.sin(t * 0.5 + s.id) * 1.6
    const eye = w.camera.position
    if (tick++ % 8 === 0) {
      for (const p of puffs) p.d = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2
      puffs.sort((a, b) => b.d - a.d)
      puffs.forEach((p, i) => {
        spot.setXYZW(i, p.x, p.y, p.z, p.s)
        look.setXYZ(i, p.shade, p.turn, +p.storm)
      })
      spot.needsUpdate = look.needsUpdate = true
    }
    if (Math.random() < dt * 5)
      w.fx.burst('smoke', volcano.x, volcano.peak * 0.8, volcano.z, {
        n: 1,
        size: 34,
        life: 9,
        speed: 16,
        area: 8,
        gravity: -1,
        color: sunset ? 0x4a3a3e : 0xdde3e6,
        to: sunset ? 0x6b5752 : 0xf4f7f9,
      })
    if (sunset && Math.random() < dt * 14)
      w.fx.burst(
        'embers',
        eye.x + (Math.random() - 0.5) * 160,
        Math.max(4, eye.y - 40),
        eye.z + (Math.random() - 0.5) * 160,
        { n: 1, size: 0.35, life: 3, speed: 9 },
      )
    const { flash } = cloudMaterial.uniforms
    flash.value *= Math.exp(-dt * 7)
    bolt.visible = flash.value > 0.25
    if (place.storm && t > next && !w.props.reducedMotion) {
      next = t + 3 + Math.random() * 7
      flash.value = 1
      const p = bolt.geometry.getAttribute('position') as T.BufferAttribute,
        x = place.storm.x + (Math.random() - 0.5) * 200,
        z = place.storm.z + (Math.random() - 0.5) * 200
      for (let i = 0; i < 14; i++)
        p.setXYZ(i, x + (Math.random() - 0.5) * 24, 190 - i * 14.6, z + (Math.random() - 0.5) * 24)
      p.needsUpdate = true
      w.sfx('thunder', { x, y: 60, z }, { range: 1100, gain: 0.8 })
    }
  }
}
function patch2(sunset: boolean) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  patch(m, { bevel: 0, detail: sunset ? 0.7 : 0.55 }, true)
  return m
}
