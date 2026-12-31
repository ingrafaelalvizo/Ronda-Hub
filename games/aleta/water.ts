import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { kelp, pools, rocks } from './lagoon'
import { skin, storm, tideClock } from './forge'

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const grain = (x: number, z: number) => {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v)
  const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * a,
    low = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * a
  return top + (low - top) * b
}
// Sea floor height. Collision circles meet the water line at y = 0.
export function floorMap(wreck: boolean) {
  const islands = rocks(wreck).filter((r) => r[2] > 1)
  return (x: number, z: number) => {
    let d = 99
    for (const [u, v, r] of islands) {
      const a = Math.atan2(z - v, x - u)
      d = Math.min(d, Math.hypot(x - u, z - v) - r - Math.sin(a * 3 + u) * 0.3 - Math.sin(a * 5 + v) * 0.18)
    }
    const dune = grain(x * 0.12, z * 0.12) * 1.5 + grain(x * 0.33 + 9, z * 0.33) * 0.5 - 1
    if (d < 0) return 0.05 + 1.15 * (1 - Math.exp(d * 0.55)) + dune * 0.12
    const rim = clamp((Math.max(Math.abs(x) - 58, Math.abs(z) - 50) + 3) / 16, 0, 1)
    let y = 0.05 - 4.1 * (1 - Math.exp(-d / 3.7)) + dune * Math.min(1, d / 6) - rim * rim * 5
    for (const p of pools) y -= 3.4 * Math.exp(-((x - p.x) ** 2 + (z - p.z) ** 2) / 14)
    return y
  }
}
const wide = 190,
  tall = 168
export function seabed(w: World, wreck: boolean) {
  const at = floorMap(wreck)
  const g = new T.PlaneGeometry(wide, tall, 172, 152)
  g.rotateX(-Math.PI / 2)
  const p = g.getAttribute('position') as T.BufferAttribute,
    paint = new Float32Array(p.count * 3)
  const sand = new T.Color(0xf3dba6),
    wet = new T.Color(0xd9b981),
    pale = new T.Color(0xfff0c8),
    weed = new T.Color(0x5b9462),
    rock = new T.Color(0x9a8a78),
    c = new T.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = at(x, z)
    p.setY(i, y)
    c.copy(sand).lerp(pale, clamp(y * 0.9, 0, 1))
    if (y < 0.12) c.lerp(wet, clamp(1 - Math.abs(y + 0.02) * 4, 0, 1) * 0.75)
    const patch = grain(x * 0.1 + 40, z * 0.1) * 0.7 + grain(x * 0.36, z * 0.36) * 0.3
    if (y < -1.4) c.lerp(weed, clamp((patch - 0.5) * 6, 0, 0.85))
    if (y < -1) c.lerp(rock, clamp((grain(x * 0.17, z * 0.17 + 70) - 0.66) * 7, 0, 0.8))
    if (kelp.some(([u, v, r]) => Math.hypot(x - u, z - v) < r + 0.8)) c.lerp(weed, 0.7)
    c.multiplyScalar(0.9 + hash(x, z) * 0.12)
    paint.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(paint, 3))
  g.computeVertexNormals()
  const floor = new T.Mesh(g, skin(w).solid)
  floor.receiveShadow = true
  w.scene.add(floor)
  return at
}
export function surface(w: World, at: (x: number, z: number) => number) {
  const nx = 256,
    nz = 226,
    data = new Uint16Array(nx * nz)
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++)
      data[j * nx + i] = T.DataUtils.toHalfFloat(
        at(((i + 0.5) / nx - 0.5) * wide, ((j + 0.5) / nz - 0.5) * tall),
      )
  const map = new T.DataTexture(data, nx, nz, T.RedFormat, T.HalfFloatType)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      map: { value: map },
      tide: tideClock,
      storm,
      sun: { value: new T.Vector3(-0.5, 0.75, 0.3).normalize() },
      flash: { value: 0 },
    },
    vertexShader: `varying vec3 q; uniform float tide, storm;
    void main(){ vec4 p = modelMatrix * vec4(position, 1.);
      p.y += (sin(p.x * .32 + tide * 1.2) + sin(p.z * .41 - tide * .9)) * (.05 + storm * .13);
      q = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 q; uniform sampler2D map; uniform float tide, storm, flash; uniform vec3 sun;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float swell(vec2 p){ return n(p * .55 + tide * vec2(.35, .2)) + .55 * n(p * 1.4 - tide * vec2(.3, .45)) + .28 * n(p * 3.3 + tide * vec2(-.6, .5)); }
    void main(){
      vec2 uv = q.xz / vec2(${wide}., ${tall}.) + .5;
      float deep = max(0., -texture2D(map, uv).r);
      if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) deep = 9.;
      float e = .12, a = swell(q.xz), force = .55 + storm * 1.1;
      vec3 nrm = normalize(vec3((a - swell(q.xz + vec2(e, 0.))) * force, e * 3.4, (a - swell(q.xz + vec2(0., e))) * force));
      vec3 eye = normalize(cameraPosition - q);
      float thick = 1. - exp(-deep * .42);
      vec3 body = mix(vec3(.02,.66,.66), vec3(.008,.21,.40), smoothstep(.1, 1., thick));
      body = mix(body, mix(vec3(.05,.2,.24), vec3(.008,.045,.09), thick), storm * .82);
      float alpha = mix(.1, .44, thick);
      float rim = .03 + .97 * pow(1. - max(0., dot(nrm, eye)), 5.);
      vec3 sky = mix(vec3(.55,.83,1.), vec3(.16,.2,.27), storm);
      vec3 color = mix(body, sky, clamp(rim * 1.2, 0., .3));
      alpha = max(alpha, rim * .5);
      float glint = pow(max(0., dot(reflect(-sun, nrm), eye)), 260.) * (1. - storm);
      float crest = smoothstep(1.16, 1.42, a) * (.10 + storm * .55);
      // Foam rolls up the beach in two broken bands.
      float edge = deep + (n(q.xz * 1.7 + tide * .3) - .5) * .28;
      float roll = .3 + .16 * sin(tide * .9 + q.x * .2 + q.z * .16);
      float foam = smoothstep(roll, roll - .1, edge) * (.55 + .45 * n(q.xz * 5.));
      foam += .6 * (1. - smoothstep(.0, .07, abs(edge - roll - .24))) * n(q.xz * 3.1 - tide * .2);
      foam = clamp(foam * (.95 + storm * .4) + crest * n(q.xz * 6.), 0., 1.);
      color = mix(color, vec3(.93, 1., .98) * (1. - storm * .45), foam);
      alpha = mix(alpha, .95, foam);
      color += vec3(1.,.96,.82) * glint * 5. + flash * vec3(.5,.6,.8);
      gl_FragColor = vec4(color, clamp(alpha + glint, 0., 1.));
    }`,
  })
  const m = new T.Mesh(new T.PlaneGeometry(420, 420, 110, 110).rotateX(-Math.PI / 2), material)
  m.renderOrder = 2
  w.scene.add(m)
  w.controller.signal.addEventListener('abort', () => map.dispose())
  return material
}
export const heave = (x: number, z: number, t: number, rough: number) =>
  (Math.sin(x * 0.32 + t * 1.2) + Math.sin(z * 0.41 - t * 0.9)) * (0.05 + rough * 0.13)
