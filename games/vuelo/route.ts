import * as T from 'three'
import type { World } from '../common/stage'
import { scenery } from './terrain'
import { skies } from './weather'
import { destination, ports } from './plans'
import { approachLights, glideSlope } from './guidance'
import { plane } from '../common/sky'
import { rng } from '../common/net'
import { batch, gold, ink, red, sky, steel, white, label } from './jet'

function airport(w: World, offset: number, start: boolean) {
  const b = w.part.bind(w),
    g = w.group(w.terrain, 0, 0, -offset),
    r = rng(492)
  const z = start ? -410 : -300
  b(g, 0x609973, 0, -15.3, z, 1130, 30, 4270, 'tube')
  b(g, 0xd6c292, 0, -20.6, z, 1150, 40, 4320, 'tube')
  b(g, 0x74be9b, 0, -21.54, z, 1220, 40.5, 4420, 'tube')
  b(g, 0x5c9e75, 0, -0.47, z, 344, 0.62, 2570)
  b(g, 0x6f8284, 0, -0.14, z, 85, 0.22, 2520)
  b(g, 0x394858, 0, -0.106, z, 70, 0.207, 2470)
  b(g, 0x738792, 140, -0.098, z, 130, 0.176, 2400)
  if (!start) {
    for (let i = 0; i < 14; i++) {
      const dz = 1020 + i * 50
      b(g, ink, 0, 1, dz, 16, 1, 0.7)
      for (let n = -2; n <= 2; n++)
        b(g, i % 3 === 0 ? 0xffcf71 : 0xb7ffe5, n * 3.6, 2, dz, 1.25, 0.9, 1.2, 'box', { glow: 4 })
    }
  }
  for (let i = 0; i < 76; i++) {
    const dz = z + 1200 - i * 32
    b(g, white, 0, 0.026, dz, 0.77, 0.056, 16)
    for (const d of [-1, 1]) {
      b(g, white, d * 32, 0.013, dz, 0.44, 0.04, 32)
      b(g, 0xeeba52, d * 38, 0.018, dz, 0.3, 0.042, 32)
      b(g, ink, d * 34, 0.208, dz, 0.41, 0.411, 0.438)
      b(g, i % 5 ? 0xffeda4 : 0x63f1df, d * 34, 0.47, dz, 0.65, 0.17, 0.651, 'box', { glow: 2.8 })
      for (let j = 0; j < 2; j++) b(g, 0x283743, d * (3.9 + j * 1.02), 0.014, dz, 0.55, 0.02, r() * 29)
    }
    if (i % 4 === 1) {
      b(g, 0x617884, 56, -0.081, dz, 44, 0.135, 26)
      b(g, gold, 86, 0.01, dz, 119, 0.035, 0.25)
    }
  }
  for (const dz of [z + 1040, z - 1040, -64]) {
    for (let i = -6; i <= 6; i++) if (i) b(g, white, i * 4, 0.019, dz, 2.45, 0.052, 23)
    for (const d of [-1, 1]) b(g, white, d * 13, 0.024, dz - 61, 4.7, 0.056, 44)
  }
  for (let i = -4; i <= 4; i++) {
    const dz = z + 50 + i * 139
    b(g, 0xb8cbd4, 226, 9, dz, 108, 18, 132)
    for (let j = -5; j <= 5; j++) {
      b(g, 0x23445c, 171.85, 8, dz + 11 * j, 1, 12, 9)
      for (let a = 0; a < 6; a++) b(g, 0x87b2bf, 171.1, 3 + 2 * a, dz + 11 * j, 0.45, 1.54, 8.5)
      b(g, 0xe9e9e3, 163.4, 11.5, dz + 11 * j, 1.8, 22, 1.8)
      b(g, 0x4096ad, 164.9, 13.2, dz + 11 * j, 8, 1, 10)
    }
    b(g, 0xffb868, 164, 28.6, dz, 2, 0.65, 133)
    for (let j = 0; j < 3; j++) {
      b(g, steel, 200, 31, dz - 31 + j * 27, 10, 5, 12)
      b(g, ink, 193, 32, dz - 31 + j * 27, 5, 1, 9)
    }
    b(g, ink, 218, 20, dz, 105, 18, 133)
    for (let j = -6; j <= 6; j++) {
      b(g, 0x4f92a1, 165.1, 21, dz + 10 * j, 0.54, 11, 9)
      b(g, 0xe4b57b, 164.7, 18.7, dz + 10 * j, 0.68, 0.26, 9.1)
    }
    b(g, white, 221, 29, dz, 123, 1.95, 138)
    for (let k = 0; k < 2; k++) {
      const gate = dz + k * 64 - 28
      b(g, steel, 151, 6, gate, 46, 4, 5)
      b(g, white, 149, 8, gate, 49, 0.69, 5.25)
      b(g, ink, 147, 6, gate - 2.51, 36, 2, 0.32)
      b(g, ink, 147, 6, gate + 2.51, 36, 2, 0.32)
      b(g, white, 125, 6, gate, 9, 5, 7)
      b(g, sky, 125, 6, gate, 9.11, 2.7, 7.11)
      b(g, ink, 126, 2.4, gate, 1.8, 4.8, 2.2)
      b(g, ink, 126, 1, gate, 3, 1.9, 2.6, 'tube')
      for (let n = 0; n < 5; n++) b(g, 0xf2e5d8, 132 + 6 * n, 6, gate, 0.43, 4, 5.6)
      const craft = w.group(g, 108, 3, gate - 5)
      craft.scale.setScalar(5.54)
      craft.rotation.y = -1.35
      plane(w, craft, i % 2 ? 0x1495af : 0xe9983d)
      for (const d of [-1, 1]) {
        b(g, gold, 113, 0.012, gate + d * 27, 52, 0.05, 0.26)
        const cart = w.group(g, 86, 0, gate + d * 18)
        b(cart, i % 2 ? 0xe7d791 : 0x7cc3ce, 0, 1.99, 0, 3.3, 2.48, 7)
        b(cart, white, 0, 1.25, 4.3, 3.1, 1.4, 2.44)
        b(cart, ink, 0, 2.38, 4.3, 2.9, 0.93, 2.37)
        for (const n of [-2, 3]) b(cart, ink, 0, 0.65, n, 1.36, 3.6, 1.36, 'tube').rotation.z = 1.57
      }
    }
    for (let j = 0; j < 34; j++) {
      const x = -74 - r() * 182,
        d = dz + 132 * r()
      b(g, 0x9c785b, x, 3, d, 1.36, 6, 1.28)
      b(g, r() > 0.5 ? 0x3a875c : 0x28654b, x, 6, d, 7, 8 + r() * 10, 7, 'cone')
    }
  }
  for (const side of [-1, 1]) {
    const tower = w.group(g, -112, 0, z + side * 293)
    b(tower, white, 0, 26, 0, 13, 53, 13, 'tube')
    b(tower, ink, 0, 51, 0, 23, 7, 23, 'tube')
    b(tower, 0x418f9d, 0, 59, 0, 27, 9, 27, 'tube')
    b(tower, white, 0, 64, 0, 32, 2, 32, 'tube')
    b(tower, red, 0, 69, 0, 1.4, 16, 1.4)
    for (let j = 0; j < 7; j++) {
      b(g, white, -56, 6, z + side * j * 119, 0.91, 12, 0.91)
      b(g, red, -56, 10, z + side * j * 119, 0.95, 2, 0.95)
    }
  }
}

export function route(w: World, len: number) {
  const b = w.part.bind(w),
    r = rng(400)
  w.sky(0xffd7a5, 5900, 280, {
    top: 0x368ad4,
    sun: 0xffdda5,
    size: 0.052,
    haze: 0.36,
    clouds: 0.48,
    glow: 0.94,
  })
  w.look.shafts = 0.43
  w.look.exposure = 0.94
  w.camera.far = 9500
  w.camera.updateProjectionMatrix()
  w.light.position.set(6, 3.9, -10)
  w.light.intensity = 2.32
  w.hemi.intensity = 1.95
  const dest = destination(w.s.destination)
  const relief = scenery(w, dest, len)
  const skyCycle = skies(w)
  const night = { value: 0 }
  // Sky dome and the specular water share the same sun vector.
  const t = { value: 0 },
    cloud = { value: 0 },
    mist = { value: 0 }

  const water = new T.Mesh(
    new T.PlaneGeometry(20000, 20000),
    new T.ShaderMaterial({
      uniforms: {
        t,
        cloud,
        night,
        mist,
        sunDir: w.skybox.uniforms.sunDir,
        horizon: w.skybox.uniforms.horizon,
      },
      vertexShader: `varying vec3 p;
      void main(){vec4 v=modelMatrix*vec4(position,1.); p=v.xyz;gl_Position=projectionMatrix*viewMatrix*v;}`,
      fragmentShader: `varying vec3 p;uniform float t,cloud,night,mist; uniform vec3 sunDir,horizon;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.55);}
float noise(vec2 p){vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),f.x),f.y);}
    void main(){
      vec3 ray=normalize(p-cameraPosition);
      vec3 sun=normalize(sunDir);
      vec3 haze=horizon;
      float chop=noise(p.xz*.015+vec2(t*.08,0.))+.37*noise(p.zx*.049-t*.11)+.16*noise(p.xz*.21+t*.25);
      float drift=sin(p.x*.038+t*.22+p.z*.021)+1.8*sin(p.z*.014-p.x*.017-t*.37)+7.*chop;
      float wave=sin((p.x+p.z*.26)*.067+t*.32+drift)+.61*cos(p.z*.274+p.x*.18-t*.64+drift*.58);
      float shoal=.44+.26*cos(p.x*.002+p.z*.006)+.16*sin(p.x*.005)+.12*sin(p.z*.018+p.x*.026+wave*.22);
      vec3 base=mix(vec3(.005,.067,.14),vec3(.012,.31,.36),smoothstep(.1,.86,shoal+chop*.12));
      vec3 normal=normalize(vec3(.11*wave,1.,.11*cos(p.x*.48+p.z*.11+t+drift)));
      float white=smoothstep(1.39,1.61,wave)*smoothstep(.05,1.,drift);
      base+=vec3(.26,.36,.35)*white*(1.-smoothstep(900.,2700.,distance(p,cameraPosition)));
      base*=1.-.78*night-.15*cloud;
      base=mix(base,horizon,.52*pow(1.-abs(ray.y),4.));
      base+=mix(vec3(.95,.66,.36),vec3(.4,.51,.76),night)*pow(max(0.,dot(reflect(ray,normal),sun)),120.)*(.54+.23*wave)*(1.-cloud*.88);
      float nearFog=mix(1250.-900.*cloud,80.,mist);
      float farFog=mix(5700.-2650.*cloud,980.,mist);
      gl_FragColor=vec4(mix(base,haze,smoothstep(nearFog,farFog,distance(cameraPosition,p))),1.);
    }`,
    }),
  )
  water.rotation.x = -Math.PI / 2
  w.scene.add(water)
  airport(w, 0, true)
  airport(w, len * 0.65, false)
  airport(w, len, false)
  const lights = w.group(w.scene)
  const lamps = Array.from({ length: 4 }, (_, i) => {
    const x = -64 + i * 7
    b(lights, ink, x, 0.65, 0, 5.5, 1.3, 2)
    return b(lights, 0xfdfdeb, x, 2.2, 0, 4, 2.4, 1.7, 'box', { glow: 4 })
  })
  const redLamp = w.mat(0xff2514, 'box', { glow: 4 })
  const whiteLamp = lamps[0].material

  const shuttle = Array.from({ length: 5 }, (_, n) => {
    const cart = w.group(w.scene)
    b(cart, n % 2 ? 0xffb34e : 0x4cc3ab, 0, 1, 0, 2.2, 1, 4.66)
    b(cart, ink, 0, 2, -1.16, 2.06, 1.15, 2.16)
    b(cart, white, 0, 2.5, -1.16, 2.17, 0.15, 2.23)
    b(cart, 0xff8032, 0, 2.7, -1.16, 0.65, 0.27, 0.33)
    b(cart, steel, 0, 1.7, 0.96, 1.63, 0.63, 2)
    for (const s of [-1, 1]) {
      b(cart, ink, 0, 0.59, s * 1.6, 1.2, 2.46, 1.2, 'tube').rotation.z = 1.57
      b(cart, gold, s * 0.88, 1.04, -2.32, 0.24, 0.26, 0.2)
    }
    for (let i = 0; i < 3; i++) {
      const z = 4.5 + i * 3.9
      b(cart, steel, 0, 0.66, z, 2.13, 0.32, 3.31)
      b(cart, ink, 0, 0.53, z, 1, 2.41, 1, 'tube').rotation.z = 1.57
      for (const s of [-1, 1]) b(cart, s < 0 ? 0xaf5547 : 0x446682, 0, 1.35, z + s * 0.74, 1.8, 0.98, 1.27)
    }
    batch(cart)
    return cart
  })
  const gateSign = w.group(w.scene, 161, 24, 0)
  label(gateSign, 'ALBA   •   TERMINAL  3', '#ffe1a2', 0, 0, 0, 87, 9, -Math.PI / 2, '#123046')
  const arrival = w.group(w.scene, 161, 24, -len)
  label(
    arrival,
    ports[dest].name.toUpperCase() + '   •   ' + ports[dest].code,
    '#ffe1a2',
    0,
    0,
    0,
    96,
    9,
    -Math.PI / 2,
    '#123046',
  )
  const count = Math.round(len / 980) + 3
  for (let i = -10; i < count; i++) {
    const z = -i * 980
    const side = i % 2 ? -1 : 1
    if (Math.min(Math.abs(z), Math.abs(z + len), Math.abs(z + len * 0.65)) < 2750) continue
    const ferry = w.group(w.terrain, side * (110 + r() * 310), 0, z + 40)
    b(ferry, ink, 0, 0, 0, 12, 6, 46)
    b(ferry, white, 0, 5, 11, 11, 12, 12)
    b(ferry, red, 0, 4, -8, 11, 6, 25)
    b(ferry, 0x99dcca, 0, -1.3, 66, 7, 0.61, 99)
    b(ferry, 0x76c4cc, 0, 9, 11, 11.4, 2, 12.5)
    b(ferry, steel, 0, 14, 12, 1, 14, 1)
    for (const side of [-1, 1]) b(ferry, 0xb4ebe6, side * 12, -1, 52, 2, 1.1, 88).rotation.y = side * 0.17
  }
  let cells: { mesh: T.InstancedMesh; centre: T.Vector3; radius: number }[] | undefined
  let lastCull = -Infinity

  return (s: any, time: number, exterior: boolean) => {
    if (!cells) {
      cells = w.terrain.children
        .filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh)
        .map((mesh) => ({
          mesh,
          centre: mesh.boundingSphere!.center,
          radius: mesh.boundingSphere!.radius,
        }))
    }
    if (Math.abs(lastCull - s.d) > 80) {
      lastCull = s.d
      for (const cell of cells)
        cell.mesh.visible = cell.centre.distanceTo(w.camera.position) - cell.radius < 4600
    }
    t.value = time
    cloud.value = s.cloud
    mist.value = s.wx.fog
    relief(s.d)
    night.value = skyCycle(s, time, exterior)
    const goal = s.alt ? len * 0.65 : len
    lights.position.z = -goal
    lights.visible = s.flight && Math.abs(goal - s.d) < 5000
    if (lights.visible) {
      const remaining = goal - s.d
      const whites = approachLights(s.y - Math.max(0, remaining * glideSlope), remaining)
      for (let i = 0; i < lamps.length; i++) lamps[i].material = i < whites ? whiteLamp : redLamp
    }
    const location = s.d > len * 0.37 ? (s.alt ? len * 0.65 : len) : 0
    for (let n = 0; n < shuttle.length; n++) {
      const car = shuttle[n]
      car.visible = Math.abs(location - s.d) < 2600
      car.position.set(n % 2 ? 68 : 57, 0, -location + 280 - ((time * (6 + n) + n * 184) % 1160))
    }
    water.position.set(w.camera.position.x, -1.55, w.camera.position.z)
  }
}
