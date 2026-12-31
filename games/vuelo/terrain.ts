import * as T from 'three'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { elevation } from './land'
import type { Destination } from './plans'

export function scenery(w: World, dest: Destination, length: number) {
  const alpine = dest === 'alpine',
    port = dest === 'harbor'
  const blocks: { start: number; end: number; mesh: T.Mesh }[] = []
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  // Thin strata and mottled foliage use world coordinates to stay continuous over cell boundaries.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 relief;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n relief=position;')
    shader.fragmentShader =
      `
  varying vec3 relief;
  float rockHash(vec2 p){p=fract(p*vec2(128.21,345.37)); p+=dot(p,p+41.2); return fract(p.x*p.y);}
  float rockNoise(vec2 p){vec2 a=floor(p),q=fract(p); q=q*q*(3.-2.*q);
    return mix(mix(rockHash(a),rockHash(a+vec2(1.,0.)),q.x),mix(rockHash(a+vec2(0.,1.)),rockHash(a+1.),q.x),q.y);}
  ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  vec2 coord=relief.xz+vec2(.39,-.85)*relief.y;
  float patchy=rockNoise(coord*.025)*.56+rockNoise(coord*.079)*.29+rockNoise(coord*.24)*.15;
  vec3 aspect=normalize(cross(dFdx(relief),dFdy(relief)));
  float slope=1.-abs(aspect.y);
  float layers=rockNoise(vec2(coord.x*.015,relief.y*.076+patchy*2.));
  vec3 stone=vec3(.17,.162,.15)*(.55+.85*layers);
  diffuseColor.rgb=mix(diffuseColor.rgb,stone,smoothstep(.43,.95,slope)*.75);
  diffuseColor.rgb*=.65+patchy*.72;
  `,
      )
  }
  const b = w.part.bind(w),
    r = rng(904)
  const color = new T.Color()
  const sx = 54,
    sz = 28,
    size = 1540
  for (let z0 = -size * 4; z0 < length + size * 4; z0 += size)
    for (const side of [-1, 1]) {
      const geometry = new T.PlaneGeometry(1, 1, sx, sz)
      const pos = geometry.attributes.position
      const tones = new Float32Array(pos.count * 3)
      for (let v = 0; v < pos.count; v++) {
        const i = v % (sx + 1),
          j = Math.floor(v / (sx + 1))
        const x = side === 1 ? 460 + i * 70 : -460 - (sx - i) * 70
        const d = z0 + size * (1 - j / sz),
          h = elevation(dest, x, d)
        pos.setXYZ(v, x, h, -d)
        const snow = alpine && h > 384 + r() * 96
        const rock = alpine ? h > 230 : h > 162
        const beach = h < 10 + r() * 6
        const tone = snow
          ? 0xd5e2ef
          : beach
            ? alpine
              ? 0x827f74
              : 0xe1c794
            : rock
              ? alpine
                ? 0x6c7585
                : 0x497363
              : alpine
                ? 0x31533e
                : port
                  ? 0x507763
                  : 0x438151
        color.setHex(tone).multiplyScalar(0.82 + r() * 0.31 + (snow ? 0.02 : h * 0.00021))
        color.toArray(tones, v * 3)
        if (!beach && !rock && j % 2 === 0 && Math.abs(x) < 2160 && i % 2 === 0 && r() > 0.52) {
          const forest = w.group(w.terrain, x, h, -d)
          for (let k = 0; k < 4; k++)
            b(
              forest,
              k % 2 ? 0x224636 : 0x2f6045,
              (r() - 0.5) * 34,
              8,
              (r() - 0.5) * 32,
              14,
              24 + r() * 16,
              13,
              'cone',
            )
        }
      }
      geometry.setAttribute('color', new T.BufferAttribute(tones, 3))
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
      const mesh = new T.Mesh(geometry, mat)
      mesh.receiveShadow = true
      w.scene.add(mesh)
      blocks.push({ start: z0, end: z0 + size, mesh })
    }
  // Small shore towns in the natural coves, with taller buildings and docks at Port Luma.
  for (let j = 0; j < length + 3600; j += port ? 480 : 1260) {
    const side = r() < 0.5 ? 1 : -1
    let x = side * 570
    while (Math.abs(x) < 2220 && elevation(dest, x, j) < 12) x += side * 25
    if (Math.abs(x) >= 2220) continue
    const town = w.group(w.terrain, x, 0, -j)
    const t = port ? 26 : 10
    for (let i = 0; i < t; i++) {
      const px = side * (i % 4) * 44,
        pz = (Math.floor(i / 4) - 2) * 43
      const h = elevation(dest, x + px, j - pz)
      if (h < 2 || h > 125) continue
      const tall = port ? 42 + r() ** 2 * 153 : 16 + r() * 34
      const glass = port && i % 3 === 0
      b(town, glass ? 0x345873 : i % 3 ? 0xe7d3ba : 0x9baebb, px, h + tall * 0.5 - 12, pz, 30, tall + 24, 31)
      b(town, port ? 0x62707d : 0xbc5947, px, h + tall, pz, 31, 3, 32)
      for (let k = 1; k < tall / 15; k++) {
        b(town, k % 2 ? 0xffca71 : 0x9ec8e5, px - side * 15.2, h + 12 * k, pz, 0.55, 2, 24, 'box', {
          glow: 0.8,
        })
      }
    }
    if (port) {
      b(town, 0x455462, -side * 95, -1, -9, 234, 5, 155)
      for (let k = 0; k < 6; k++) {
        b(town, k % 2 ? 0xd35437 : 0x36a097, -side * 122, 4, -61 + k * 19, 35, 7, 14)
      }
      b(town, 0xed952c, -side * 185, 32, 25, 5, 63, 5)
      b(town, 0xffb343, -side * 193, 61, 25, 83, 6, 6)
    }
  }
  return (d: number) => {
    for (const cell of blocks) cell.mesh.visible = d > cell.start - 5900 && d < cell.end + 5900
  }
}
