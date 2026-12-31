import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { surface } from '../common/render'
import { edge, pillars, railSpan } from './map'
import { lights, span, type Lamp } from './lights'
import type { Storm } from './weather'

const noise = `
float hash21(vec2 p) {
  vec3 p3=fract(p.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float grit(vec2 p){
 vec2 u=fract(p);
 u=u*u*(3.-2.*u);
 vec2 f=floor(p);
 return mix(mix(hash21(f),hash21(f+vec2(1.,0.)),u.x),mix(hash21(f+vec2(0.,1.)),hash21(f+1.),u.x),u.y);
}
`
function road(w: World, map: T.Texture) {
  // A mirrored camera sees traffic, players and lights on the world layer.
  // Rough patches and expanding raindrop rings split the reflected image.
  const road = new Reflector(new T.PlaneGeometry(span, span), {
    textureWidth: 768,
    textureHeight: 432,
    multisample: 0,
    clipBias: 0.001,
    shader: {
      name: 'RainPavement',
      uniforms: {
        tDiffuse: { value: null },
        color: { value: null },
        textureMatrix: { value: null },
        clock: { value: 0 },
        rain: { value: 1 },
        lamps: { value: null },
        mist: { value: new T.Color() },
        flood: { value: 0 },
        lit: { value: 1 },
        glare: { value: 0 },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 reflected;
        varying vec3 world;
        void main(){
          reflected=textureMatrix*vec4(position,1.);
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float clock, rain, flood, lit, glare;
        uniform sampler2D lamps;
        uniform vec3 mist;
        varying vec4 reflected;
        varying vec3 world;
        ${noise}
        void main(){
          vec2 uv=reflected.xy/reflected.w;
          vec2 p=world.xz;
          vec4 lightMap=texture2D(lamps,p / ${span.toFixed(1)} + .5);
          float n=grit(p*vec2(.55,.94))+.34*grit(p*2.1)+.13*grit(p*19.);
          float wet=max(smoothstep(.48,.7,n),flood);
          vec2 swell=vec2(sin(p.x*.9+clock*1.7)+sin(p.y*1.6-clock*2.3),cos(p.y*1.1+clock*1.4)+sin(p.x*2.1+clock*2.));
          float pebble=grit(p*29.);
          float grain=hash21(floor(p*215.));
          float noiseY=grit(p*vec2(8.,75.)+clock*.43);
          vec2 q=p*2.35;
          float seed=hash21(floor(q));
          float phase=fract(clock*1.9+seed*9.);
          vec2 ring=fract(q)-.5;
          float ripple=(1.-smoothstep(.008,.044,abs(length(ring)-phase*.48)))*(1.-phase)*step(1.-.23*rain,seed);
          vec2 distortion=vec2(pebble-.5,noiseY-.5)*(.005+.037*(1.-wet)) + ripple*ring*.052 + swell*flood*.006;
          vec3 mirror=texture2D(tDiffuse,uv+distortion).rgb;
          vec3 delta=cameraPosition-world;
          float grazing=1.-clamp(normalize(delta).y,0.,1.);
          vec3 base=vec3(.016,.032,.051)*(.56+grain*.57+pebble*.43)*(1.86-1.26*rain);
          vec3 ink=mix(base,mirror,.07+grazing*(.24+wet*.44));
          if(flood>0.){
            float foam=smoothstep(.62,.95,grit(p*1.3+vec2(clock*.5,clock*.23))*grit(p*3.7-vec2(clock*.8,0.))*1.9);
            ink=mix(ink,mirror*.55+vec3(.012,.06,.075),flood*.62)+vec3(.1,.2,.22)*foam*flood*(.35+lit*.4);
          }
          float seam=(1.-flood)*step(.995,max(fract(p.x*.25),fract(p.y*.17)));
          ink*=1.-seam*.53;
          ink+=vec3(.09,.19,.24)*ripple*wet;
          ink+=vec3(.12,.22,.32)*pow(grain,12.)*.1;
          ink+=lightMap.rgb*lit*(.054+.105*rain)*(.56+.44*pebble);
          ink+=vec3(.16,.22,.32)*glare*(.35+wet*.5);
          ink*=lightMap.a;
          ink=mix(ink,mist,smoothstep(30.,180.,length(delta))*.8);
          gl_FragColor=vec4(ink,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    },
  })
  road.rotation.x = -Math.PI / 2
  w.scene.add(road)
  const uniforms = (road.material as T.ShaderMaterial).uniforms
  uniforms.lamps.value = map
  uniforms.mist.value = w.scene.fog!.color
  w.controller.signal.addEventListener('abort', () => road.getRenderTarget().dispose(), { once: true })
  // Flood water is the same mirror, lifted off the street.
  return (t: number, rain: number, storm: Storm, glare: number) => {
    road.position.y = storm.water
    uniforms.flood.value = Math.min(1, storm.water * 3)
    uniforms.lit.value = 1 - storm.dark
    uniforms.glare.value = glare
    uniforms.clock.value = t
    uniforms.rain.value = Math.min(1.7, rain)
  }
}

function texture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function storm(w: World, rail: boolean, boxes: number[][]) {
  const p = w.terrain,
    b = w.part.bind(w, p),
    rand = rng(1607)
  const blue = 0x4cf8ff,
    amber = 0xffad41,
    dark = 0x132134,
    light = 0xe5f3ff
  const lamps: Lamp[] = []
  function halo(x: number, y: number, z: number, ink: number, width: number, height: number) {
    lamps.push({ x, y, z, color: new T.Color(ink), width, height })
  }
  // Keep the thousands of cargo ribs and locks in local batches. One batch
  // spanning the whole district was always visible, even facing the edge.
  const trim = new Map<string, number[][]>(),
    windows: number[][] = []
  const detail = (...args: number[]) => {
    const key = Math.floor(args[1] / 52) + '/' + Math.floor(args[3] / 52)
    if (!trim.has(key)) trim.set(key, [])
    trim.get(key)!.push(args)
  }
  const decals = new Map<T.Texture, T.Matrix4[]>()
  function panel(
    x: number,
    y: number,
    z: number,
    face: number,
    width: number,
    height: number,
    map: T.Texture,
  ) {
    if (!decals.has(map)) decals.set(map, [])
    const transform = new T.Matrix4().makeRotationY(face)
    transform.scale(new T.Vector3(width, height, 1)).setPosition(x, y, z)
    decals.get(map)!.push(transform)
  }
  const board = texture(1024, 256, (c) => {
    c.fillStyle = '#0f202d'
    c.fillRect(0, 0, 1024, 256)
    c.fillStyle = '#ff9932'
    c.fillRect(698, 0, 326, 256)
    c.fillStyle = '#0e1d30'
    c.font = '900 248px Arial'
    c.fillText(rail ? '09' : '04', 718, 217)
    c.fillStyle = '#d2fcff'
    c.font = '900 110px Arial'
    c.fillText(rail ? 'CENTRAL' : 'RAINDOCK', 30, 155)
    c.fillStyle = '#46e0ff'
    c.fillRect(36, 184, 604, 8)
    for (let i = 0; i < 14; i++) c.fillRect(40 + i * 41, 212, 27, 8)
  })
  for (let side = 0; side < 2; side++) {
    const d = side ? 1 : -1
    // Elevated access gantry and hanging route panels beyond the last cover.
    const long = rail ? railSpan : 46
    b(dark, 0, 7.4, 24 * d, long, 1.5, 2)
    if (rail) {
      for (const x of pillars) b(dark, x, 3.5, d * 24, 0.53, 7, 1)
      for (const k of [-0.6, 0.6])
        b(0x93a5b8, 0, 8.2, d * 24 + k, long, 0.12, 0.1, 'box', { metal: 0.8, rough: 0.3 })
    }
    b(blue, 0, 6.67, 22.95 * d, long - 1, 0.095, 0.12)
    b(0x3e5668, 0, 8.08, d * 24, long, 0.15, 3)
    for (let x = -21; x < 22; x += 6) {
      b(dark, x, 3.5, d * 24, 0.53, 7, 1)
      b(amber, x, 1, d * 24, 0.55, 1.92, 1.06)
      b(light, x, 6.45, d * 23, 0.7, 0.26, 0.21, 'box', { glow: 2.2 })
      halo(x, 6.46, d * 22.81, 0x59dbff, 5.8, 2.8)
    }
    for (let x = -20; x <= 20 && !rail; x += 2) {
      b(dark, x, 8.8, d * 23, 0.06, 1.3, 0.06)
      b(0x829db9, x, 9.36, d * 23, 2, 0.055, 0.06)
    }
    panel(0, 7.78, d * 22.36, side * Math.PI, 10.4, 2.6, board)
    // Perimeter luminaires
    for (let j = -21; j <= 21; j += 7) {
      const x = d * 21.83
      b(dark, x, 3.85, j, 0.13, 7.7, 0.13)
      b(0x506784, x - d * 0.67, 7.7, j, 1.65, 0.16, 0.28)
      b(0xffdd84, x - d * 1.3, 7.61, j, 0.62, 0.18, 0.34, 'box', { glow: 2.4 })
      halo(x - d * 1.31, 7.5, j, 0xffab68, 8, 3.2)
    }
    // Amber hazard markings and cyan lamps lead to the corner crane beams.
    for (const side of [-1, 1]) {
      // Paired markers light the outer intersections between the freight stacks.
      for (const [x, z] of [
        [26, 76.4],
        [42, 81.9],
        [72, 104.4],
        [89, 66.4],
        [121, 113.9],
        [107, 33.9],
      ]) {
        const ink = rail ? 0x72dcff : 0xffb169
        b(dark, d * x, 5, side * z, 0.14, 10, 0.14)
        b(dark, d * x, 10, side * (z - 0.65), 0.42, 0.2, 1.6)
        b(ink, d * x, 9.86, side * (z - 1), 0.36, 0.13, 0.83, 'box', { glow: 2.4 })
        halo(d * x, 9.74, side * (z - 1), ink, 6, 3.2)
      }
      const x = d * 56,
        z = side * 57
      for (const face of [-1, 1]) {
        b(amber, x + face * 0.71, 7, z, 0.08, 13.9, 1.42)
        b(amber, x, 14, z + face * 1.31, 17, 1.58, 0.08)
        for (let i = -3; i <= 3; i++)
          b(dark, x + i * 2, 14, z + face * 1.36, 0.9, 1.62, 0.08).rotation.z = 0.38
        b(blue, x + face * 7, 13.12, z, 2.25, 0.16, 2.1)
        halo(x + face * 7, 12.75, z, 0x59dbff, 5.2, 2.6)
      }
    }
    for (let j = -edge - 7; j <= edge + 7; j += 6) {
      const height = 20 + rand() * 39
      const glass = [0x111b31, 0x162537, 0x0c1731][Math.floor(rand() * 3)]
      b(glass, j, height / 2, d * (edge + 10), 5.93, height, 7)
      b(glass, d * (edge + 10), height / 2, j, 7, height, 5.9)
      b(0x12233d, j, height, d * (edge + 10), 4, 2, 4)
      b(0x162a40, j, height + 1, d * (edge + 10), 0.19, 5, 0.19)
      b(0xff5937, j, height + 3.6, d * (edge + 10), 0.28, 0.33, 0.28)
      for (let k = 1; k < height - 1; k += 2.15) {
        for (const dir of [-1, 1]) {
          const light = rand()
          if (light < 0.48) {
            const pane = light < 0.2 ? 0xfeb468 : 0x5fc8ec
            windows.push([pane, j + 1.21 * dir, k, d * (edge + 6.45), 2.03, 0.84, 0.11])
            windows.push([pane, d * (edge + 6.45), k, j + 1.24 * dir, 0.11, 0.78, 2])
          }
        }
      }
      if (j === -3 || j === 9) {
        b(0x54efff, j + 2.4, height * 0.41, d * (edge + 6.37), 0.17, height * 0.72, 0.1)
      }
    }
    // Launch crane trusses, wire rope, cabins and amber warning beacons.
    for (const sign of [-1, 1]) {
      const x = d * 19,
        z = sign * 18,
        orange = 0xe85523
      for (const dir of [-1, 1]) {
        b(orange, x + dir * 0.72, 7.3, z, 0.21, 15, 0.32)
        b(orange, x - d * 6, 15.3 + dir * 0.66, z, 16, 0.18, 0.6)
      }
      for (let i = 0; i < 11; i++) {
        b(orange, x, 0.8 + i * 1.34, z, 0.14, 1.91, 0.24).rotation.z = i % 2 ? 0.8 : -0.8
        b(orange, x + d * (1.18 - i * 1.42), 15.3, z, 0.14, 1.86, 0.28).rotation.z = i % 2 ? 0.83 : -0.83
      }
      b(dark, x - d * 1.5, 14.1, z, 2.3, 1.9, 2.17)
      b(0xffbe54, x - d * 1.5, 14.27, z, 2.35, 0.71, 2.2)
      b(dark, x - d * 11, 12.24, z, 0.05, 5, 0.05)
      b(dark, x - d * 11.42, 12.24, z, 0.05, 5, 0.05)
      b(amber, x - d * 11.22, 9.77, z, 0.94, 0.53, 0.5)
      b(0xff7c42, x - d * 14, 16.12, z, 0.2, 0.24, 0.2)
      halo(x - d * 14, 16.23, z, 0xff5b31, 3.6, 2)
    }
    // Freight shelters, shelter ribs and weather strips
    const x = d * 15,
      z = d * 9
    b(0x294156, x, 5.56, z, 13, 0.36, 17)
    for (const k of [-1, 1]) {
      b(dark, x + 6.4 * k, 5.52, z, 0.34, 0.83, 17)
      b(k < 0 ? blue : amber, x + 6.59 * k, 5.5, z, 0.095, 0.095, 16.8)
      for (const h of [-1, 1]) {
        b(dark, x + k * 6, 2.75, z + h * 8, 0.46, 5.6, 0.46)
        b(amber, x + k * 6, 0.69, z + h * 8, 0.51, 1.38, 0.51)
        b(0xaffdff, x + k * 2, 5.19, z + h * 3, 0.3, 0.11, 4.25, 'box', { glow: 1.4 })
        halo(x + k * 2, 5.12, z + h * 3, 0x55c5ff, 4.5, 2.1)
      }
    }
    for (let i = -10; i <= 10; i++) {
      b(0xbf9e50, d * 3, 0.012, i * 2, 0.1, 0.012, 1.3)
      b(0x38536a, d * 20.75, 0.03, i * 2, 0.13, 0.035, 1.93)
      b(0x303d49, d * 3.48, 0.006, i * 2, 0.055, 0.01, 2)
    }
  }
  cargo(w, boxes, rail, panel, detail)
  const box = new T.BoxGeometry(),
    metal = surface(0xffffff, { bevel: 0 }),
    transform = new T.Matrix4(),
    ink = new T.Color()
  for (const parts of trim.values()) {
    const small = new T.InstancedMesh(box, metal, parts.length)
    parts.forEach(([color, x, y, z, width, height, depth], i) => {
      small.setMatrixAt(i, transform.makeScale(width, height, depth).setPosition(x, y, z))
      small.setColorAt(i, ink.setHex(color))
    })
    small.receiveShadow = true
    // The pavement still reflects the containers, markings and lights.
    // Skip subpixel fittings in its low-resolution second pass.
    small.layers.set(1)
    w.scene.add(small)
  }
  // Warm and cool high-rise windows show through the rain beyond the yard.
  const glass = new T.MeshBasicMaterial({
    fog: false,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  // Only the inward face of each distant window is visible from the arena.
  // The same geometry is drawn again by the wet pavement reflection.
  const skyline = new T.InstancedMesh(new T.PlaneGeometry(), glass, windows.length)
  windows.forEach(([color, x, y, z, width, height, depth], i) => {
    const side = depth > width
    const yaw = side ? (-Math.sign(x) * Math.PI) / 2 : z > 0 ? Math.PI : 0
    transform.makeRotationY(yaw).scale(new T.Vector3(side ? depth : width, height, 1))
    skyline.setMatrixAt(i, transform.setPosition(x, y, z))
    skyline.setColorAt(i, ink.setHex(color))
  })
  w.scene.add(skyline)
  const boards: T.MeshBasicMaterial[] = []
  for (const [map, list] of decals) {
    const batch = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.3 }),
      list.length,
    )
    list.forEach((m, i) => batch.setMatrixAt(i, m))
    boards.push(batch.material)
    w.scene.add(batch)
  }
  const lighting = lights(w, rail, lamps, boxes)
  const time = road(w, lighting.map)
  // Fixed signs and lamps share a few batched materials, so a blackout just dims those.
  let fixtures: { m: T.MeshStandardMaterial; glow: number }[] | undefined,
    dimmed = 0
  function blackout(dark: number) {
    if (dark === dimmed) return
    fixtures ??= (() => {
      const found = new Map<T.Material, number>()
      w.scene.traverse((o) => {
        const m = (o as T.Mesh).material as T.MeshStandardMaterial | undefined
        if (m?.customProgramCacheKey?.().startsWith('glow')) found.set(m, m.emissiveIntensity)
      })
      return [...found].map(([m, glow]) => ({ m: m as T.MeshStandardMaterial, glow }))
    })()
    dimmed = dark
    for (const { m, glow } of fixtures) m.emissiveIntensity = glow * (1 - dark)
    for (const m of boards) m.color.setScalar(1 - dark * 0.86)
  }
  return (t: number, matchSeconds: number, dt: number, inside: boolean, storm: Storm, strike: number) => {
    // Failing lamps stutter before they go out.
    const stutter =
      storm.dark > 0 && storm.dark < 1 && !w.props.reducedMotion
        ? Number(Math.sin(t * 41) + Math.sin(t * 17) > 0.2)
        : 1
    const now = { ...storm, dark: storm.dark * (0.35 + 0.65 * stutter) }
    const weather = lighting.update(matchSeconds, dt, inside, now, strike)
    glass.opacity = 0.13 * Math.min(1, weather.rain) * (1 - now.dark * 0.9)
    blackout(now.dark)
    time(w.props.reducedMotion ? 0 : t, weather.rain, now, weather.flash)
    return weather
  }
}

function cargo(
  w: World,
  boxes: number[][],
  rail: boolean,
  panel: (
    x: number,
    y: number,
    z: number,
    face: number,
    width: number,
    height: number,
    map: T.Texture,
  ) => void,
  detail: (...args: number[]) => void,
) {
  const b = w.part.bind(w, w.terrain),
    dark = 0x131e2c
  const decals = [0, 1, 2, 3].map((i) =>
    texture(512, 256, (c) => {
      c.fillStyle = '#f7fbec'
      c.font = '900 124px Arial'
      c.fillText(['DOCK', 'N34', 'C06', 'AXL'][i], 19, 112)
      c.font = '700 32px Arial'
      c.fillText('UTX · 70' + (i + 1) + '   /   MAX  06', 22, 161)
      c.fillStyle = '#ffc63e'
      for (let j = 0; j < 8; j++) {
        c.beginPath()
        const x = 24 + j * 56
        c.moveTo(x, 231)
        c.lineTo(x + 32, 231)
        c.lineTo(x + 54, 189)
        c.lineTo(x + 22, 189)
        c.fill()
      }
    }),
  )
  for (const [i, [x, z, dx, dz, h]] of boxes.entries()) {
    const train = rail && h > 3
    const base = train ? 0xa1b3bd : [0x027794, 0xbe4328, 0x396788, 0x956f37, 0x225375][i % 5]
    b(base, x, h / 2, z, dx, h, dz, 'box', { rough: 0.42, metal: 0.18, detail: 0.56 })
    // Long sightlines show many containers. Batch the ribs, fittings and
    // locks as simple instances so the yard doesn't need a mesh per hinge.
    for (const k of [-1, 1]) {
      const front = z + (k * dz) / 2,
        side = x + (k * dx) / 2
      for (const y of [0.12, h - 0.07]) {
        detail(dark, x, y, front, dx, 0.14, 0.18)
        detail(dark, side, y, z, 0.16, 0.14, dz)
      }
      for (let j = -dx / 2 + 0.16; j < dx / 2; j += 0.31)
        detail(base, x + j, h / 2, front, 0.103, h - 0.18, 0.1)
      for (let j = -dz / 2 + 0.16; j < dz / 2; j += 0.31)
        detail(base, side, h / 2, z + j, 0.114, h - 0.18, 0.106)
      for (const d of [-1, 1]) {
        detail(dark, x + (d * dx) / 2, h / 2, front, 0.147, h, 0.16)
        detail(0x8da1ac, x + d * dx * 0.37, h / 2, front + k * 0.075, 0.054, h - 0.21, 0.048)
        for (const y of [0.22, h - 0.23]) {
          detail(0xd9a746, x + d * dx * 0.46, y, front + k * 0.105, 0.182, 0.092, 0.032)
          detail(0x222f43, x + d * dx * 0.37, y, front + k * 0.073, 0.125, 0.09, 0.105)
        }
      }
      const height = Math.min(0.91, h * 0.45, dx * 0.28)
      panel(x, h * 0.56, front + k * 0.075, k < 0 ? Math.PI : 0, height * 2, height, decals[i % 4])
      if (dz >= 2.5)
        panel(side + k * 0.09, h * 0.59, z, (k * Math.PI) / 2, height * 2, height, decals[(i + 1) % 4])
      if (train) {
        b(dark, side, 2.1, z, 0.25, 1, dz - 0.46)
        b(0xffad35, side, 1.31, z, 0.26, 0.23, dz)
        for (let n = 1; n < dz - 1; n += 1.37) detail(0x496b87, side, 2.22, z - dz / 2 + n, 0.26, 0.64, 1)
      }
    }
  }
}
