// Port Meridian: wet streets with a planar reflection, lit towers, shops, tunnels, harbour and viaduct.
import * as T from 'three'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { avenues, cuts, gates, inCut, puddles, tunnels } from './metro'
import {
  Blocks,
  Kit,
  Quads,
  canvas,
  facade,
  freeze,
  glowMaterial,
  leafy,
  matrix,
  neon,
  night,
  noiseCode,
  pool,
  scatter,
  solid,
  water,
} from './kit'
const signs = [
  ['Neko Ramen', '#ff5d73'],
  ['Bar Luna', '#59e7ff'],
  ['Harbour 24', '#ffd35c'],
  ['Vinyl', '#ff7ad9'],
  ['Tacos Mar', '#ffb03a'],
  ['Hotel Sol', '#ff6b4a'],
  ['Arcade', '#8cff7a'],
  ['Pharmacy', '#67ffb0'],
  ['Kaffe', '#ffe2b0'],
  ['Meridian', '#7fb4ff'],
  ['Tyre Club', '#ff4d4d'],
  ['Blue Note', '#6f8bff'],
  ['Sushi Go', '#ff9466'],
  ['Cinema 9', '#fff07a'],
  ['Dive Shop', '#4df0e0'],
  ['Florist', '#ff9ad0'],
  ['Pizza Roma', '#ff6448'],
  ['Records', '#c08bff'],
  ['Bodega', '#ffc861'],
  ['Night Gym', '#a5ff5e'],
  ['Coast Rush', '#ffcf3e'],
  ['Volt Motors', '#5ec8ff'],
  ['Boost Cola', '#ff5555'],
  ['Port FM 98', '#7affd6'],
]
const cols = 4,
  rows = 7
function signAtlas() {
  return canvas(1024, 896, (g) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    signs.forEach(([text, color], i) => {
      const x = (i % cols) * 256,
        y = Math.floor(i / cols) * 128
      const dim = i % 3 === 0
      g.fillStyle = dim ? '#0c0f1a' : color + '2e'
      g.beginPath()
      g.roundRect(x + 4, y + 8, 248, 112, 14)
      g.fill()
      g.strokeStyle = color
      g.lineWidth = i % 2 ? 5 : 2
      g.stroke()
      g.font = (i % 2 ? 'italic 800 ' : '800 ') + "50px 'Barlow Condensed','Outfit Variable',sans-serif"
      g.shadowColor = color
      g.shadowBlur = 16
      g.fillStyle = color
      g.fillText(text, x + 128, y + 66, 222)
      g.shadowBlur = 0
      g.fillStyle = '#fffc'
      g.fillText(text, x + 128, y + 66, 222)
    })
    // Corner boards: arrow chevrons and the checkered banner.
    for (const [i, flip] of [
      [24, 1],
      [25, -1],
    ]) {
      const x = (i % cols) * 256,
        y = Math.floor(i / cols) * 128
      g.fillStyle = '#ffb52e'
      g.fillRect(x, y, 256, 128)
      g.fillStyle = '#14161f'
      for (let k = 0; k < 3; k++) {
        g.beginPath()
        const at = (v: number) => x + 128 + flip * (v - 128)
        const b = 18 + k * 80
        g.moveTo(at(b), y + 14)
        g.lineTo(at(b + 32), y + 14)
        g.lineTo(at(b + 66), y + 64)
        g.lineTo(at(b + 32), y + 114)
        g.lineTo(at(b), y + 114)
        g.lineTo(at(b + 34), y + 64)
        g.fill()
      }
    }
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 8; j++) {
        g.fillStyle = (i + j) % 2 ? '#10131c' : '#ffffff'
        g.fillRect(512 + i * 16, 768 + j * 16, 16, 16)
      }
    g.fillStyle = '#fff'
    g.fillRect(768, 768, 256, 128)
  })
}
const tile = (i: number) => {
  const x = i % cols,
    y = Math.floor(i / cols)
  return [x / cols + 0.002, 1 - (y + 1) / rows + 0.002, (x + 1) / cols - 0.002, 1 - y / rows - 0.002]
}
export const boards = { atlas: signAtlas, tile, right: 24, left: 25, checker: 26, blank: 27 }
function reflection(w: World, ground: T.Mesh) {
  const target = new T.WebGLRenderTarget(960, 540, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const eye = new T.PerspectiveCamera(),
    project = new T.Matrix4(),
    plane = new T.Plane(),
    clip = new T.Vector4(),
    q = new T.Vector4(),
    look = new T.Vector3(),
    size = new T.Vector2(),
    old = new T.Color()
  eye.layers.set(1)
  let busy = false
  ground.onBeforeRender = (renderer, scene, camera) => {
    if (busy || !(camera instanceof T.PerspectiveCamera) || camera === eye || w.pipe.tier === 'low') return
    busy = true
    // Mirror the camera in the street plane and clip everything below it.
    camera.getWorldDirection(look)
    eye.position.setFromMatrixPosition(camera.matrixWorld)
    const height = eye.position.y
    eye.up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new T.Quaternion()))
    eye.up.y *= -1
    eye.up.negate()
    look.multiplyScalar(10).add(eye.position)
    eye.position.y = -height
    look.y = -look.y
    eye.up.negate().setY(Math.abs(eye.up.y))
    eye.lookAt(look)
    eye.updateMatrixWorld()
    eye.projectionMatrix.copy(camera.projectionMatrix)
    project.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    project.multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    plane
      .setFromNormalAndCoplanarPoint(new T.Vector3(0, 1, 0), new T.Vector3(0, 0.02, 0))
      .applyMatrix4(eye.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const e = eye.projectionMatrix.elements
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    renderer.getSize(size)
    const before = renderer.getRenderTarget(),
      shadows = renderer.shadowMap.autoUpdate,
      alpha = renderer.getClearAlpha()
    renderer.getClearColor(old)
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.setClearColor(w.skybox.uniforms.horizon.value.clone().lerp(w.skybox.uniforms.top.value, 0.35), 1)
    renderer.clear()
    // Matrices are already current in this frame.
    scene.matrixWorldAutoUpdate = false
    renderer.render(scene, eye)
    scene.matrixWorldAutoUpdate = true
    renderer.setClearColor(old, alpha)
    renderer.shadowMap.autoUpdate = shadows
    renderer.setRenderTarget(before)
    busy = false
  }
  return { target, project }
}
function street() {
  const m = new T.MeshStandardMaterial({ color: 0x2b2e36, roughness: 0.6 })
  const uniforms = {
    mirror: { value: null as T.Texture | null },
    project: { value: new T.Matrix4() },
    pools: { value: puddles.map(([x, z, r]) => new T.Vector3(x, z, r)) },
    time: { value: 0 },
    wetness: { value: 1 },
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRoad; varying vec4 vMirror; uniform mat4 project;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRoad = (modelMatrix * vec4(position, 1.)).xyz; vMirror = project * vec4(vRoad, 1.);',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vRoad; varying vec4 vMirror; uniform sampler2D mirror; uniform vec3 pools[${puddles.length}]; uniform float time, wetness;\n${noiseCode}
        float wet = 0., standing = 0.;
        float band(float v, float c, float h){ float e = fwidth(v) * .8 + .004; return smoothstep(c - h - e, c - h + e, v) * (1. - smoothstep(c + h - e, c + h + e, v)); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vRoad.xz, s = abs(mod(p + 42., 84.) - 42.);
          float patches = noise2(p * .045), grain = noise2(p * 5.) * .5 + noise2(p * 19.) * .5, fine = 1. / (1. + fwidth(p.x) * 9. + fwidth(p.y) * 9.);
          diffuseColor.rgb *= .72 + .5 * patches + (grain - .5) * .5 * fine;
          float seam = band(abs(mod(p.x + p.y * .02 + 6., 21.) - 10.5), 0., .05) + band(abs(mod(p.y + 9., 27.) - 13.5), 0., .05);
          diffuseColor.rgb *= 1. - .35 * min(1., seam) * fine;
          // Tyre-polished lanes
          float track = max(step(s.x, 11.) * step(12., s.y), 0.) * band(abs(abs(s.x - 2.6) - .85), 0., .3) + step(s.y, 11.) * step(12., s.x) * band(abs(abs(s.y - 2.6) - .85), 0., .3);
          diffuseColor.rgb *= 1. - .16 * track;
          float ink = 0.; vec3 tone = vec3(.82, .84, .86);
          for (int k = 0; k < 2; k++) {
            float a = k == 0 ? s.x : s.y, b = k == 0 ? s.y : s.x, along = k == 0 ? p.y : p.x, across = k == 0 ? p.x : p.y;
            if (a > 12.4 || b < 13.) continue;
            float yellow = b > 18.5 ? band(a, .2, .07) : 0.;
            float dash = b > 18.5 ? band(a, 5.4, .07) * step(mod(along, 8.), 3.6) : 0.;
            float edge = band(a, 10.9, .08) * step(17., b);
            float cross = band(b, 15.2, 1.5) * step(a, 10.8) * step(.5, fract(across / 1.45));
            float hold = band(b, 17.9, .18) * step(a, 10.8);
            float white = max(max(dash, edge), max(cross, hold));
            ink = max(ink, max(white, yellow)); if (yellow > .01) tone = vec3(.95, .62, .14);
          }
          float worn = smoothstep(.12, .5, noise2(p * 1.7) * .6 + noise2(p * 7.) * .4);
          diffuseColor.rgb = mix(diffuseColor.rgb, tone * .78, ink * (.45 + .5 * worn));
          for (int i = 0; i < ${puddles.length}; i++) {
            float d = length(p - pools[i].xy) / pools[i].z + (noise2(p * .5) - .5) * .7;
            standing = max(standing, 1. - smoothstep(.62, .82, d));
          }
          standing = max(standing, smoothstep(.66, .8, noise2(p * .13 + 9.)) * smoothstep(8., 11., max(s.x * step(s.x, 12.4), s.y * step(s.y, 12.4))));
          wet = wetness * mix(.32 + .38 * noise2(p * .11 + 4.), 1., standing);
          diffuseColor.rgb *= 1. - .42 * wet;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(.78, .14, wet);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec2 p = vRoad.xz; vec3 v = normalize(cameraPosition - vRoad); float far = length(cameraPosition - vRoad);
          vec2 uv = vMirror.xy / vMirror.w;
          float ripple = (1. - standing) * .02 + .0025;
          uv += (vec2(noise2(p * 3.1), noise2(p * 3.1 + 40.)) - .5) * ripple * min(1., 14. / far) * vec2(1., 2.2);
          float blur = mix(3.1, .3, standing); vec3 c = vec3(0.);
          // Wet asphalt smears lights toward the viewer.
          for (int i = -2; i <= 2; i++) c += min(textureLod(mirror, uv + vec2(0., float(i) * .017 * (1. - standing)), blur).rgb, vec3(7.)) * .2;
          float f = .05 + .95 * pow(1. - max(0., v.y), 4.2);
          totalEmissiveRadiance += c * f * wet * mix(.62, .92, standing);
        }`,
      )
  }
  m.customProgramCacheKey = () => 'street'
  return { m, uniforms }
}
export function town(w: World) {
  const root = w.group(w.scene),
    rand = rng(289),
    pick = <V>(v: V[]) => v[Math.floor(rand() * v.length)]
  const { m: road, uniforms } = street()
  const plane = new T.Mesh(new T.PlaneGeometry(536, 536, 12, 12).rotateX(-Math.PI / 2), road)
  plane.receiveShadow = true
  root.add(plane)
  const view = reflection(w, plane)
  uniforms.mirror.value = view.target.texture
  uniforms.project.value = view.project
  const stone = new Kit(),
    metal = new Kit(),
    glow = new Kit(),
    blocks = new Blocks(168),
    sign = new Quads(),
    pools = new Quads()
  const palettes = [
    [0x8c5a4c, 0xa8745c, 0x6e4a48, 0xb58a6a],
    [0x5d6a80, 0x46536b, 0x74809a, 0x39445c],
    [0xb9ab97, 0x9c9488, 0xc9b9a0, 0x857b74],
    [0x3e5e6e, 0x4f7a80, 0x2f4a5e, 0x68868c],
  ]
  const trees: T.Matrix4[] = [],
    parked: T.Matrix4[] = [],
    walkers: [number, number][] = []
  const shopSigns = (x: number, z: number, wide: number, nx: number, nz: number) => {
    const n = Math.floor(wide / 8)
    for (let i = 0; i < n; i++) {
      const at = (i - (n - 1) / 2) * 7.6,
        i0 = Math.floor(rand() * 24),
        ux = nz,
        uz = -nx
      if (rand() > 0.22)
        sign.push(
          [x + ux * (at - 2.7) + nx * 0.16, 3.72, z + uz * (at - 2.7) + nz * 0.16],
          [ux * 5.4, 0, uz * 5.4],
          [0, 1.25, 0],
          tile(i0),
        )
      if (rand() > 0.62) {
        // Blade sign that faces along the street
        const y = 5.6 + rand() * 3,
          o = [x + ux * (at + 3.6), y, z + uz * (at + 3.6)]
        const j = Math.floor(rand() * 24)
        for (const f of [1, -1])
          sign.push(
            [o[0] + (f > 0 ? 0 : nx * 2.6) + ux * f * 0.04, y, o[2] + (f > 0 ? 0 : nz * 2.6) + uz * f * 0.04],
            [nx * f * 2.6, 0, nz * f * 2.6],
            [0, 1.3, 0],
            tile(j),
          )
      }
      const awning = pick([0xc8413a, 0x2f7f78, 0xd9a441, 0x3d4f8f, 0xe8dcc6])
      if (rand() > 0.35)
        stone.box(
          awning,
          x + ux * at + nx * 0.75,
          3.35,
          z + uz * at + nz * 0.75,
          nx ? 1.5 : 5.6,
          0.1,
          nz ? 1.5 : 5.6,
          nx ? { rz: -nx * 0.28 } : { rx: nz * 0.28 },
        )
    }
  }
  for (let bx = 0; bx < 6; bx++)
    for (let bz = 0; bz < 6; bz++) {
      const a = avenues[bx] + 42,
        c = avenues[bz] + 42,
        cut = cuts.find(
          (q) => Math.abs((q.a[0] + q.b[0]) / 2 - a) < 42 && Math.abs((q.a[1] + q.b[1]) / 2 - c) < 42,
        ),
        park = cut?.gate === 8
      stone.box(0x7d8189, a, 0.02, c, 59, 0.3, 59, { round: 0.12 })
      stone.box(park ? 0x4f7a41 : 0x62666f, a, 0.1, c, park ? 53 : 51.5, 0.2, park ? 53 : 51.5)
      const near = cut && gates[cut.gate],
        style = pick(palettes),
        dense = Math.max(0, 1 - Math.hypot(a, c) / 260)
      if (park) {
        for (let i = 0; i < 46; i++) {
          const x = a - 24 + rand() * 48,
            z = c - 24 + rand() * 48
          const d = cut!,
            ux = (d.b[0] - d.a[0]) / 71,
            uz = (d.b[1] - d.a[1]) / 71
          if (Math.abs((x - d.a[0]) * uz - (z - d.a[1]) * ux) > 8.5)
            trees.push(matrix(x, 0.15, z, rand() * 6, 0.9 + rand() * 0.6))
        }
        stone.tube(0xb7b2a6, a - 12, 0.5, c - 12, 5, 0.8, { sides: 24 })
        glow.tube(0x59d8ff, a - 12, 0.86, c - 12, 4.5, 0.05, { sides: 24 })
        stone.tube(0xb7b2a6, a - 12, 1.4, c - 12, 1.1, 2, { top: 0.5 })
      } else
        for (const u of [-1, 1])
          for (const v of [-1, 1]) {
            const x = a + u * 13.4,
              z = c + v * 13.4
            if (near && Math.sign(near[0] - a) === u && Math.sign(near[1] - c) === v) {
              // Open corner beside a passage: stalls and lanterns
              for (let i = 0; i < 5; i++) {
                const f = i / 4,
                  sx = a + u * (24 - f * 18),
                  sz = c + v * (6 + f * 18)
                stone.box(pick([0xc8413a, 0xe0a93a, 0x2f8f86]), sx + u * 4, 2.5, sz + v * 4, 3, 0.12, 3, {
                  ry: 0.78,
                })
                stone.box(0x5b4636, sx + u * 4, 0.7, sz + v * 4, 2.4, 1, 1.4, { ry: 0.78 })
                for (const k of [-1, 1])
                  glow.ball(0xffb45a, sx + u * 4 + k, 2.15, sz + v * 4 - k, 0.34, 0.42, 0.34)
              }
              continue
            }
            const h = 13 + rand() ** 1.7 * (26 + dense * 74),
              wide = 23.6 + rand() * 1.2,
              color = pick(style),
              kind = h > 48 ? pick([2, 3, 3]) : pick([1, 1, 2]),
              seed = rand()
            blocks.box(x, 0.2, z, wide, 4.4, wide, 0x3a3d47, 4, seed)
            stone.box(0x8d8a86, x, 4.75, z, wide + 0.7, 0.4, wide + 0.7)
            for (const [nx, nz] of [
              [u, 0],
              [0, v],
            ])
              shopSigns(x + (nx * wide) / 2, z + (nz * wide) / 2, wide, nx, nz)
            const base = h > 40 ? 9 + rand() * 8 : h
            blocks.box(x, 4.8, z, wide, base, wide, color, h > 48 ? pick([1, 2]) : kind, seed)
            let top = 4.8 + base
            if (h > 40) {
              const slim = wide * (0.62 + rand() * 0.2)
              stone.box(0x59606c, x, top + 0.2, z, wide + 0.3, 0.5, wide + 0.3)
              blocks.box(x + u * 1.4, top, z + v * 1.4, slim, h - base, slim, color, kind, seed + 0.37)
              top += h - base
              if (rand() > 0.35) {
                blocks.box(
                  x + u * 1.4,
                  top,
                  z + v * 1.4,
                  slim * 0.66,
                  5 + rand() * 9,
                  slim * 0.66,
                  color,
                  kind,
                  seed + 0.6,
                )
                top += 5
              }
              metal.tube(0x4a5160, x + u * 1.4, top + 12, z + v * 1.4, 0.16, 16, { sides: 5 })
              glow.ball(0xff3a2e, x + u * 1.4, top + 20, z + v * 1.4, 0.7, 0.7, 0.7)
              if (rand() > 0.3) {
                const tone = pick([0x47e6ff, 0xff5aa8, 0xffb640, 0x8f7bff])
                for (const [p, q] of [
                  [1, 1],
                  [1, -1],
                  [-1, 1],
                ])
                  glow.box(
                    tone,
                    x + u * 1.4 + (p * slim) / 2,
                    4.8 + base + (h - base) / 2,
                    z + v * 1.4 + (q * slim) / 2,
                    0.22,
                    h - base,
                    0.22,
                  )
              }
            } else {
              stone.box(0x7a7672, x, top + 0.3, z, wide + 0.4, 0.8, wide + 0.4)
              if (rand() > 0.5) {
                metal.tube(0x7b5a45, x - 4, top + 4, z + 3, 1.7, 3, { sides: 12 })
                metal.tube(0x4c3a30, x - 4, top + 6, z + 3, 1.9, 1.2, { top: 0.1, sides: 12 })
                for (const k of [-1, 1]) metal.box(0x3a3f4a, x - 4 + k, top + 1.6, z + 3, 0.15, 2.4, 2)
              }
              if (rand() > 0.45) {
                const f = rand() > 0.5,
                  i0 = 20 + Math.floor(rand() * 4)
                const o = f ? [x - u * 5, top + 2, z + v * 9] : [x + u * 9, top + 2, z - v * 5]
                for (const q of [1, -1])
                  sign.push(
                    f
                      ? [o[0] - 5.5 * v * q, o[1], o[2] + q * 0.1 * v]
                      : [o[0] + q * 0.1 * u, o[1], o[2] + 5.5 * u * q],
                    f ? [11 * v * q, 0, 0] : [0, 0, -11 * u * q],
                    [0, 5, 0],
                    tile(i0),
                  )
                metal.box(0x303642, o[0], top + 1.4, o[2], f ? 10 : 0.3, 1.2, f ? 0.3 : 10)
              }
            }
            for (let i = 0; i < 3; i++)
              metal.box(
                pick([0x9aa0a8, 0x6d737c]),
                x - 6 + rand() * 12,
                Math.min(top, 5 + base) + 0.9,
                z - 6 + rand() * 12,
                2,
                1.4,
                1.6,
              )
          }
      // Curb life: trees, parked cars, benches, hydrants
      for (const [nx, nz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const px = (k: number) => a + nx * 28.2 + nz * k,
          pz = (k: number) => c + nz * 28.2 + nx * k
        for (const k of [-21, -7, 7, 21])
          if (!inCut(px(k), pz(k)) && !(cut && Math.abs(k) < 22))
            trees.push(matrix(px(k), 0.15, pz(k), rand() * 6, 0.62 + rand() * 0.2))
        for (const k of [-14, 0, 14])
          if (!cut && rand() > 0.42) {
            parked.push(matrix(a + nx * 27.9 + nz * k, 0.18, c + nz * 27.9 + nx * k, nx ? 0 : Math.PI / 2))
          }
        if (rand() > 0.5)
          stone.box(
            0x7a5a3e,
            a + nx * 25.9 + nz * 10,
            0.6,
            c + nz * 25.9 + nx * 10,
            nx ? 0.5 : 2,
            0.12,
            nx ? 2 : 0.5,
          )
        metal.tube(0xc23b30, px(-24), 0.5, pz(-24), 0.16, 0.7, { sides: 8 })
      }
      if (!park) walkers.push([a, c])
    }
  // Passages: bright paving, arches and a glass roof
  for (const c of cuts) {
    const mx = (c.a[0] + c.b[0]) / 2,
      mz = (c.a[1] + c.b[1]) / 2,
      yaw = Math.atan2(c.b[0] - c.a[0], c.b[1] - c.a[1]),
      length = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]),
      ux = Math.sin(yaw),
      uz = Math.cos(yaw)
    stone.box(c.grip ? 0x8b7f78 : 0x8a7350, mx, 0.115, mz, c.half * 2 + 1.6, 0.2, length - 14, { ry: yaw })
    for (let i = 0; i < 6; i++) {
      const f = (i - 2.5) * 8.2,
        x = mx + ux * f,
        z = mz + uz * f,
        side = c.half + 1
      if (c.grip) {
        for (const d of [-1, 1])
          metal.box(0x39424f, x + uz * d * side, 2.9, z - ux * d * side, 0.24, 5.6, 0.24, { ry: yaw })
        metal.box(0x39424f, x, 5.7, z, side * 2 + 0.3, 0.24, 0.24, { ry: yaw })
        glow.box(c.gate === 6 ? 0xff5a86 : 0x57e4ff, x, 5.5, z, side * 2 - 0.4, 0.09, 0.12, { ry: yaw })
      } else
        for (const d of [-1, 1]) {
          metal.tube(0x2c3a34, x + uz * d * side, 1.6, z - ux * d * side, 0.07, 3, { sides: 6 })
          glow.ball(0xffd48a, x + uz * d * side, 3.2, z - ux * d * side, 0.42, 0.42, 0.42)
        }
      pools.ground(x, 0.24, z, 13, 13, c.gate === 6 ? 0xff6a8c : c.grip ? 0x57d4ff : 0xffc27a)
    }
  }
  // Lamps along every avenue
  const lamp = new Kit(),
    bulbs = new Kit(),
    spots: T.Matrix4[] = []
  lamp.tube(0x343c49, 0, 3.6, 0, 0.09, 7.2, { top: 0.06, sides: 7 })
  lamp.tube(0x262c36, 0, 0.4, 0, 0.17, 0.8, { sides: 8 })
  lamp.beam(0x343c49, [0, 7.1, 0], [0, 7.5, 2.5], 0.09)
  lamp.box(0x20252e, 0, 7.5, 2.8, 0.34, 0.14, 1.1, { round: 0.05 })
  bulbs.box(0xffd9a0, 0, 7.41, 2.85, 0.24, 0.05, 0.85)
  for (const i of avenues)
    for (let j = -238; j < 252; j += 28) {
      const along = Math.abs(j - Math.round(j / 84) * 84)
      if (along < 13) continue
      for (const d of [-1, 1])
        for (const flip of [0, 1]) {
          if (Math.abs(i + d * 12.9) > 263) continue
          const x = flip ? j : i + d * 12.9,
            z = flip ? i + d * 12.9 : j
          if (tunnels.some((t) => Math.abs(x - t.x) < 15 && z > t.from - 4 && z < t.to + 4) || inCut(x, z))
            continue
          spots.push(matrix(x, 0.15, z, flip ? (d > 0 ? Math.PI : 0) : -d * (Math.PI / 2)))
          pools.ground(x - (flip ? 0 : d * 3.4), 0.03, z - (flip ? d * 3.4 : 0), 15, 15, 0xffb56a)
        }
    }
  const steel = solid(0.55, 0.4)
  scatter(root, lamp.geometry(), steel, spots)
  scatter(root, bulbs.geometry(), neon(0.5, 4), spots, { layer: true, cast: false })
  // Tunnels
  for (const t of tunnels) {
    const length = t.to - t.from,
      z = (t.from + t.to) / 2,
      s = Math.sign(t.x)
    for (const d of [-1, 1]) {
      stone.box(0x8b8d92, t.x + d * 12.9, 3.4, z, 1, 7.4, length)
      stone.box(0xd8d4c8, t.x + d * 12.35, 1.5, z, 0.12, 1.9, length)
      stone.box(0xffb02e, t.x + d * 12.33, 2.55, z, 0.13, 0.16, length)
    }
    stone.box(0x565a62, t.x, 7.35, z, 27, 0.7, length + 1)
    stone.box(0x72767e, t.x + s * 2, 9.4, z, 30, 3.6, length - 6)
    for (let q = t.from + 3; q < t.to; q += 7) {
      for (const d of [-1, 1])
        glow.box(q % 14 < 7 ? 0xfff0cf : 0x7ddcff, t.x + d * 8.6, 6.93, q, 0.5, 0.1, 3.6)
      stone.box(0x6c7078, t.x, 6.8, q + 3.5, 25, 0.3, 0.5)
      pools.ground(t.x, 0.03, q, 24, 9, 0xffe2b0)
    }
    for (const q of [t.from, t.to]) {
      stone.box(0x9a9ca0, t.x, 8.2, q, 28.5, 2.4, 1.6)
      const out = q === t.from ? -1 : 1
      sign.push([t.x - out * 5, 7.5, q + out * 0.85], [out * 10, 0, 0], [0, 1.5, 0], tile(s > 0 ? 2 : 9))
    }
  }
  // Viaduct over the middle avenue
  for (let x = -258; x <= 258; x += 43) {
    for (const d of [-1, 1]) {
      stone.box(0x8f9299, x + 21, 4.4, d * 13.1, 1.6, 9, 1.3, { round: 0.15 })
      stone.box(0x8f9299, x + 21, 8.5, d * 11.6, 1.5, 1, 3.4)
    }
    stone.box(0x9da0a6, x + 21, 9.4, 0, 1.8, 1.1, 27.5, { round: 0.15 })
  }
  stone.box(0x858993, 0, 10.2, 0, 548, 0.8, 7.6)
  for (const d of [-1, 1]) {
    stone.box(0xa9acb2, 0, 10.9, d * 3.9, 548, 0.9, 0.3)
    glow.box(0x4fe0ff, 0, 10.35, d * 4.02, 540, 0.07, 0.07)
    metal.box(0x9aa2ac, 0, 10.72, d * 0.8, 548, 0.14, 0.14)
  }
  // Harbour on the east and south, hills and skyline on the other sides
  const sea = new T.Mesh(
    new T.PlaneGeometry(2600, 2600, 1, 1).rotateX(-Math.PI / 2).translate(0, -2.4, 0),
    water(0x0d3550, 0x3c8ea6),
  )
  sea.receiveShadow = true
  root.add(sea)
  stone.box(0x585b63, 0, -1.6, 0, 537, 3, 537)
  for (const h of [0, 1])
    for (const d of [-1, 1]) {
      const at = (along: number, y: number) => [h ? along : 265 * d, y, h ? 265 * d : along] as const
      stone.box(0x9b9ea4, ...at(0, 0.5), h ? 533 : 0.55, 1, h ? 0.55 : 533)
      metal.box(0xc9cfd6, ...at(0, 1.25), h ? 533 : 0.1, 0.1, h ? 0.1 : 533)
      for (let j = -262; j <= 262; j += 6) {
        metal.box(0xb9c0c8, ...at(j, 1.1), 0.1, 0.5, 0.1)
        if (j % 4 === 0)
          glow.box(d > 0 ? 0xff9b3d : 0x5fd8ff, ...at(j, 0.86), h ? 2.4 : 0.6, 0.12, h ? 0.6 : 2.4)
      }
    }
  const land = new Kit()
  for (let i = 0; i < 60; i++) {
    const west = i % 2,
      along = -290 + ((i >> 1) / 30) * 580,
      out = 296 + rand() * 60,
      x = west ? -out : along,
      z = west ? along : -out,
      h = 16 + rand() ** 2 * 80
    blocks.box(x, -2, z, 17 + rand() * 9, h, 17 + rand() * 9, pick(pick(palettes)), pick([1, 2, 3]), rand())
  }
  land.box(0x4d5660, -330, -1.4, 0, 130, 2.4, 780)
  land.box(0x4d5660, 0, -1.4, -330, 780, 2.4, 130)
  for (let i = 0; i < 26; i++)
    land.ball(
      pick([0x46536a, 0x54607a, 0x3d4a63]),
      -700 + rand() * 1500,
      -20,
      -560 - rand() * 160,
      240,
      90 + rand() * 170,
      160,
      2,
    )
  for (let i = 0; i < 14; i++)
    land.ball(0x46536a, -640 - rand() * 120, -20, -400 + rand() * 900, 180, 80 + rand() * 130, 240, 2)
  // Cranes, containers and a cargo ship
  for (const [x, z] of [
    [306, -170],
    [306, -96],
    [306, 120],
    [130, 312],
    [-90, 312],
  ]) {
    const flip = z > 280
    land.box(0x62666e, x, -1.2, z, flip ? 78 : 46, 2.2, flip ? 46 : 78)
    const o = (a: number, y: number, b: number): [number, number, number] =>
      flip ? [x + b, y, z + a] : [x + a, y, z + b]
    for (const a of [-7, 7])
      for (const b of [-6, 6]) land.beam(0xe2603a, o(a, 0, b), o(a * 0.8, 27, b * 0.7), 0.9)
    land.beam(0xe2603a, o(-22, 28, 0), o(36, 28, 0), 1.6, 1.6)
    land.beam(0xe2603a, o(0, 28, 0), o(0, 40, 0), 1)
    land.beam(0xb84a2c, o(0, 40, 0), o(33, 29, 0), 0.35)
    land.beam(0xb84a2c, o(0, 40, 0), o(-20, 29, 0), 0.35)
    glow.ball(0xff4030, ...o(0, 41, 0), 1.2, 1.2, 1.2)
    glow.box(0xfff0c8, ...o(10, 27, 0), 2, 0.4, 2)
    for (let i = 0; i < 20; i++)
      land.box(
        pick([0xc0442f, 0x2f6f9a, 0xd39a35, 0x3f8b68, 0x8b8f96]),
        ...o(
          -14 + (i % 3) * 3,
          1.3 + Math.floor(i / 9) * 2.6,
          -26 + (Math.floor(i / 3) % 3) * 7 + (i > 14 ? 33 : 0),
        ),
        flip ? 6.2 : 2.5,
        2.5,
        flip ? 2.5 : 6.2,
      )
  }
  const ship = [400, 20]
  land.box(0x1c2c48, ship[0], 2, ship[1], 24, 11, 150, { round: 2 })
  land.box(0xa53a30, ship[0], -2.2, ship[1], 24.4, 3, 149, { round: 1 })
  land.box(0xeef0ee, ship[0], 14, ship[1] + 58, 20, 16, 14, { round: 0.6 })
  for (let i = 0; i < 90; i++)
    land.box(
      pick([0xc0442f, 0x2f6f9a, 0xd39a35, 0x3f8b68, 0xb8bcc2]),
      ship[0] - 9 + (i % 7) * 3,
      9 + Math.floor(i / 42) * 2.8,
      ship[1] - 62 + (Math.floor(i / 7) % 6) * 17,
      2.7,
      2.7,
      15,
    )
  for (let i = 0; i < 8; i++)
    glow.box(0xffe2a8, ship[0] - 10.1, 11 + (i % 2) * 4, ship[1] + 52 + (i >> 1) * 4, 0.2, 1.2, 1.8)
  for (let i = 0; i < 22; i++) {
    const x = -230 + i * 10 + rand() * 4,
      z = 285 + (i % 2) * 14
    land.ball(0xf2f1ea, x, -1.9, z, 3, 2.4, 10, 2)
    land.box(0x2c4e72, x, -0.6, z + 0.6, 1.7, 1, 3.2, { round: 0.3 })
    land.beam(0xd9dde2, [x, -1, z - 1], [x, 10, z - 1], 0.14)
  }
  // Corner boards and the start gantry
  gates.forEach(([x, z], i) => {
    const n = gates.length,
      [px, pz] = gates[(i + n - 1) % n],
      [qx, qz] = gates[(i + 1) % n],
      ix = Math.sign(x - px),
      iz = Math.sign(z - pz),
      ox = Math.sign(qx - x),
      oz = Math.sign(qz - z),
      side = ix * oz - iz * ox
    if (!side) return
    const bx = x + ix * 13.4,
      bz = z + iz * 13.4
    if (Math.abs(bx) < 264 && Math.abs(bz) < 264) {
      for (const k of [-1, 1]) {
        const cx = x + ix * 12.9 + ox * 14 * k,
          cz = z + iz * 12.9 + oz * 14 * k
        board(cx, cz, ix, iz, side)
      }
    }
    const edge = Math.max(Math.abs(bx), Math.abs(bz)) > 263
    for (const k of edge ? [-8, 0, 8] : [])
      board(x + ix * 12.2 + ox * k, z + iz * 12.2 + oz * k, ix, iz, side)
  })
  function board(x: number, z: number, ix: number, iz: number, side: number) {
    // Seen by a driver travelling along (ix, iz)
    const ux = -iz,
      uz = ix
    sign.push(
      [x - ux * 2.6 - ix * 0.06, 1.35, z - uz * 2.6 - iz * 0.06],
      [ux * 5.2, 0, uz * 5.2],
      [0, 1.7, 0],
      tile(side > 0 ? 24 : 25),
    )
    metal.box(0x20252e, x, 1.6, z, ix ? 0.14 : 5.4, 2.3, iz ? 0.14 : 5.4)
  }
  const gx = -13
  for (const d of [-1, 1]) {
    metal.box(0x272c37, gx, 4, 252 + d * 12.4, 0.8, 8, 0.8)
    glow.box(0xffc53a, gx - 0.45, 4, 252 + d * 12.4, 0.08, 7, 0.3)
  }
  metal.box(0x272c37, gx, 8, 252, 1, 2.2, 25.6)
  sign.push([gx - 0.56, 7.1, 252 - 11.5], [0, 0, 23], [0, 1.8, 0], tile(26))
  metal.box(0x0d1018, gx - 0.57, 8, 252, 0.05, 1.8, 7.6)
  sign.push([gx - 0.62, 7.2, 252 - 3.6], [0, 0, 7.2], [0, 1.6, 0], tile(20))
  const checker = new Quads()
  checker.ground(gx, 0.02, 252, 22, 3, 0xffffff, Math.PI / 2, tile(26))
  const atlas = signAtlas()
  const paint = new T.MeshStandardMaterial({
    map: atlas,
    vertexColors: true,
    roughness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  checker.build(root, paint).receiveShadow = true
  blocks.build(root, facade())
  stone.build(root, solid(0.82), 168, true)
  metal.build(root, steel, 180)
  land.build(root, solid(0.75), 600)
  glow.build(root, neon(0.7, 3), 268, true)
  sign.build(root, neon(0.75, 2.2, atlas), true)
  const pooled = pools.build(root, glowMaterial(pool(), 0.34))
  pooled.renderOrder = 2
  // Trees
  const trunk = new Kit(),
    crown = new Kit()
  trunk.tube(0x4b3528, 0, 1.7, 0, 0.2, 3.4, { top: 0.12, sides: 6 })
  trunk.box(0x3c4048, 0, 0.06, 0, 1.6, 0.1, 1.6)
  crown
    .ball(0x6d9a4c, 0, 4.6, 0, 3.6, 3.2, 3.6)
    .ball(0x86b058, 0.8, 5.5, 0.4, 2.5, 2.3, 2.5)
    .ball(0x5a8846, -0.8, 5, -0.5, 2.6, 2.4, 2.6)
  scatter(root, trunk.geometry(), solid(0.9), trees)
  scatter(root, crown.geometry(), leafy(), trees, {
    layer: true,
    colors: trees.map(() => pick([0xffffff, 0xffe9c2, 0xd9f2c8, 0xffcf9a])),
  })
  for (const o of [w.light, w.hemi]) o.layers.enable(1)
  freeze(root)
  return {
    parked,
    walkers,
    height: (x: number, z: number) => (inCut(x, z) ? 0.2 : 0),
    frame(t: number) {
      uniforms.time.value = t
      road.envMapIntensity = 0.8 - night.value * 0.3
    },
    close: () => view.target.dispose(),
  }
}
