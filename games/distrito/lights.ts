import * as T from 'three'
import type { World } from '../common/stage'
import { edge } from './map'
import { weatherAt, type Storm } from './weather'

export type Lamp = { x: number; y: number; z: number; color: T.Color; width: number; height: number }
export const span = 2 * edge + 36

// One lookup on the wet street supplies the light from every fixture. Alpha
// carries the contact shadow from permanent cargo (never bake breakable cover).
function lampMap(lamps: Lamp[], boxes: number[][]) {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.translate(c.width / 2, c.height / 2)
  ctx.scale(c.width / span, c.height / span)
  ctx.globalCompositeOperation = 'lighter'
  for (const { x, y, z, color } of lamps) {
    const radius = Math.min(7.8, y * 0.73)
    const pool = ctx.createRadialGradient(x, z, 0, x, z, radius)
    const hex = '#' + color.getHexString()
    pool.addColorStop(0, hex)
    pool.addColorStop(0.4, hex + '99')
    pool.addColorStop(1, hex + '00')
    ctx.fillStyle = pool
    ctx.fillRect(x - radius, z - radius, 2 * radius, 2 * radius)
  }
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = 'rgba(0,0,0,.16)'
  for (const [x, z, width, depth] of boxes)
    for (const d of [0.16, 0.27, 0.4, 0.6, 0.86, 1.2])
      ctx.fillRect(x - width / 2 - d, z - depth / 2 - d, width + 2 * d, depth + 2 * d)
  const map = new T.CanvasTexture(c)
  map.flipY = false
  map.colorSpace = T.SRGBColorSpace
  return map
}

// One pass for the lamp halos and the spray under the floodlights. Face
// each column towards the current camera, including the reflected camera.
function spray(w: World, lamps: Lamp[]) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { rain: { value: 0 } },
    vertexShader: `
      varying vec2 vUv, lampUv;
      varying vec3 tint;
      varying float flood;
      void main() {
        vec3 light = instanceMatrix[3].xyz;
        vec2 bulb = vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        vec3 delta = cameraPosition - light;
        vec3 right = normalize(vec3(delta.z, 0., -delta.x) + vec3(.001,0.,0.));
        flood = 1. - step(15., light.y);
        float dx = position.x * max(bulb.x, flood * light.y * .92);
        float y = mix((1. - flood) * (light.y - bulb.y * .5), light.y + bulb.y * .5, uv.y);
        vec3 p = vec3(light.x, y, light.z) + right * dx;
        lampUv = vec2(dx, y - light.y) * 2. / bulb;
        vUv = vec2(dx / (light.y * .92) + .5, y / light.y);
        tint = instanceColor * (1. - smoothstep(46., 136., length(delta)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying vec2 vUv, lampUv;
      varying vec3 tint;
      varying float flood;
      uniform float rain;
      void main() {
        float spread = max(.06, .5 - .43 * vUv.y);
        float beam = 1. - smoothstep(0., spread, abs(vUv.x - .5));
        beam *= (.18 + pow(vUv.y, 3.)) * smoothstep(0., .13, vUv.y) * (1. - smoothstep(.95, 1., vUv.y));
        float r = length(lampUv);
        float halo = exp(-4.75 * r) * (1. - smoothstep(.6, 1., r));
        gl_FragColor = vec4(tint, beam * flood * rain * .27 + halo * (1.52 * rain));
      }
    `,
  })
  const mist = new T.InstancedMesh(new T.PlaneGeometry(), material, lamps.length)
  const matrix = new T.Matrix4()
  lamps.forEach((l, i) => {
    mist.setMatrixAt(i, matrix.makeScale(l.width, l.height, 1).setPosition(l.x, l.y, l.z))
    mist.setColorAt(i, l.color)
  })
  mist.frustumCulled = false
  w.scene.add(mist)
  return material.uniforms.rain
}

export function lights(w: World, rail: boolean, lamps: Lamp[], boxes: number[][]) {
  w.sky(0x364d68, 166, 15, { top: 0x182842, horizon: 0x677894, clouds: 0.7, size: 0.026 })
  w.light.position.set(rail ? -5 : 5, rail ? 4 : 3, -8)
  const sky = w.skybox.uniforms,
    fog = w.scene.fog as T.Fog
  const clouds = new T.Color(rail ? 0x77acde : 0x9487ac),
    horizon = new T.Color(rail ? 0xd4eafa : 0xffc398),
    sun = new T.Color(rail ? 0xfff5dd : 0xffb972),
    warm = new T.DirectionalLight(rail ? 0xff995d : 0x82dfff),
    spill = new T.PointLight(0xffffff, 0, 9)
  warm.position.set(rail ? 4 : -4, 1.7, 6)
  w.scene.add(warm, spill)
  const shadow = new T.ShadowMaterial({ color: 0x030d19, transparent: true, depthWrite: false })
  const receiver = new T.Mesh(new T.PlaneGeometry(span, span), shadow)
  receiver.rotation.x = -Math.PI / 2
  receiver.position.y = 0.002
  receiver.receiveShadow = true
  w.scene.add(receiver)
  const floods = lamps.filter((l) => l.y < 15)
  const map = lampMap(floods, boxes),
    haze = spray(w, lamps)
  w.controller.signal.addEventListener('abort', () => map.dispose(), { once: true })
  // Blend the local lights into a single short-range source. It illuminates
  // operators, weapons and metalwork without a point-light pass per fixture.
  function localLight(day: number) {
    const p = w.camera.position
    let total = 0
    spill.position.set(0, 0, 0)
    spill.color.setRGB(0, 0, 0)
    for (const l of floods) {
      const d = (l.x - p.x) ** 2 + (l.z - p.z) ** 2
      if (d > 64 || l.y < p.y || l.y > p.y + 9) continue
      const k = (1 - d / 64) ** 2 * Math.min(1, (l.y - p.y) / 2)
      total += k
      spill.position.x += l.x * k
      spill.position.y += (l.y - 0.65) * k
      spill.position.z += l.z * k
      spill.color.r += l.color.r * k
      spill.color.g += l.color.g * k
      spill.color.b += l.color.b * k
    }
    if (total > 0) {
      spill.position.divideScalar(total)
      spill.color.multiplyScalar(1 / total)
    }
    spill.intensity = Math.min(total, 1) * (38 - 18 * day)
  }
  let covered = 0
  let glare = 0
  // `strike` adds a close flash. `storm` carries the current event.
  function update(seconds: number, dt: number, inside: boolean, storm: Storm, strike = 0) {
    const weather = weatherAt(seconds, !!w.props.reducedMotion)
    const { kind, power, dark } = storm
    glare = Math.max(glare * Math.exp(-dt * 7), strike)
    const heavy = kind === 'downpour' || kind === 'lightning' ? power : 0
    weather.daylight *= 1 - Math.max(dark, heavy * 0.8, kind === 'flood' ? power * 0.5 : 0)
    weather.rain = Math.min(1.7, weather.rain + (kind === 'downpour' ? 0.8 : kind ? 0.25 : 0) * power)
    weather.flash = Math.max(weather.flash, glare)
    const { daylight: day, flash } = weather,
      rain = Math.min(1, weather.rain),
      gloom = 1 - dark * 0.72
    covered += (Number(inside) - covered) * (1 - Math.exp(-dt * 3))
    sky.top.value
      .setHex(0x081429)
      .lerp(clouds, day * day)
      .addScalar(flash * 0.15)
    sky.horizon.value
      .setHex(rail ? 0x25425d : 0x403857)
      .lerp(horizon, day * day)
      .addScalar(flash * 0.28)
    sky.ground.value.copy(sky.horizon.value).multiplyScalar(0.45)
    sky.top.value.multiplyScalar(gloom)
    sky.horizon.value.multiplyScalar(gloom)
    sky.sunColor.value.copy(sun).multiplyScalar(day * day * 1.18)
    sky.clouds.value = 0.28 + 0.37 * day
    fog.color.copy(sky.horizon.value).multiplyScalar(0.84)
    fog.far = weather.fogDistance - 24 * heavy - 26 * dark
    w.scene.environmentIntensity = (0.37 + day * 0.52) * gloom
    w.light.color.setHex(0x79bfff).lerp(sun, day)
    w.light.intensity = (0.75 + 3.7 * day) * gloom + flash * 3.4
    w.hemi.color.setHex(0x83b9ff).lerp(clouds, day * 0.44)
    w.hemi.groundColor.setHex(0x755575).lerp(horizon, 0.21 * day)
    w.hemi.intensity = (1.22 + 0.75 * day) * (1 - dark * 0.62) + flash * 1.3
    warm.intensity = (0.94 + day * 0.68) * (1 - dark * 0.5)
    w.look.exposure = weather.exposure + covered * (0.2 - day * 0.09)
    w.look.bloom = 0.63 - day * 0.26 + dark * 0.25
    w.look.threshold = 0.69 + day * 0.32
    w.look.shafts = day * 0.09
    shadow.opacity = 0.17 + 0.28 * day
    haze.value = rain * (1 - dark)
    localLight(day)
    spill.intensity *= 1 - dark
    receiver.position.y = 0.002 + storm.water
    return weather
  }
  return { update, map }
}
