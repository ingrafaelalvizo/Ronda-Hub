import * as T from 'three'
import type { Root, World } from '../common/stage'
import { rng } from '../common/net'
import { lighting } from './plans'

// Work in the raked plane of the two windshields. Each streak is cleared by
// the actual angle swept by the blade, then reappears as fresh rain accumulates.
export function windshields(w: World, cabin: Root) {
  const random = rng(6231)
  const panes = [-1, 1].map((side) => {
    const pane = w.group(cabin, side * 0.96, 1.18, -24.92)
    pane.rotation.x = 0.44
    const pivot = w.group(pane)
    w.part(pivot, 0x14283a, 0, 0.22, 0, 0.018, 0.44, 0.02)
    w.part(pivot, 0x061623, 0, 0.48, 0, 0.027, 0.63, 0.025)
    w.part(pivot, 0x516675, 0, 0.44, 0.012, 0.03, 0.062, 0.016)
    const streaks = Array.from({ length: 380 }, () => ({
      x: (random() - 0.5) * 1.66,
      y: random(),
      speed: 0.23 + random() * 0.72,
      cleared: -10,
    }))
    const vertices = new Float32Array(streaks.length * 6)
    const geometry = new T.BufferGeometry()
    const position = new T.BufferAttribute(vertices, 3).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position', position)
    const material = new T.LineBasicMaterial({ color: 0xc7eaff, transparent: true, depthWrite: false })
    const film = new T.LineSegments(geometry, material)
    film.frustumCulled = false
    pane.add(film)
    return { pivot, side, streaks, position, film }
  })
  return (s: any) => {
    const reduced = w.props.reducedMotion
    const t = s.weatherClock
    for (const { pivot, side, streaks, position, film } of panes) {
      const angle = side * (reduced || !s.wipers ? 1.5 : 1.46 * Math.cos(t * 4.8))
      const from = Math.min(angle, pivot.rotation.z)
      const to = Math.max(angle, pivot.rotation.z)
      pivot.rotation.z = angle
      film.visible = s.rain > 0.04
      if (!film.visible) continue
      film.material.opacity = s.rain * 0.44
      for (let i = 0; i < streaks.length; i++) {
        const drop = streaks[i]
        const y = 0.02 + ((drop.y + (reduced ? 0 : t * drop.speed)) % 1) * 0.82
        const a = Math.atan2(-drop.x, y)
        const swept = s.wipers && Math.hypot(drop.x, y) < 0.8
        if (swept && (reduced || (a >= from - 0.04 && a <= to + 0.04))) drop.cleared = t
        const length = t - drop.cleared < 0.54 ? 0 : 0.011 + drop.speed * 0.041
        position.setXYZ(2 * i, drop.x, y, -0.02)
        position.setXYZ(2 * i + 1, drop.x + s.wind * length * 0.02, y + length, -0.02)
      }
      position.needsUpdate = true
    }
  }
}

export function skies(w: World) {
  const g = new T.BufferGeometry()
  const vertices = new Float32Array(950 * 6)
  const random = rng(174)
  // The outer curtain starts beyond the wings, so rain never enters the cabin.
  for (let i = 0; i < vertices.length; i += 6) {
    const theta = random() * Math.PI * 2,
      r = 36 + random() * 61
    const x = r * Math.cos(theta),
      z = r * Math.sin(theta),
      y = random() * 91 - 45
    vertices.set([x, y, z, x + 0.32, y - 1.22, z + 0.91], i)
  }
  g.setAttribute('position', new T.BufferAttribute(vertices, 3))
  const mat = new T.LineBasicMaterial({
    color: 0xb1d4e5,
    transparent: true,
    opacity: 0.29,
    depthWrite: false,
  })
  const rain = new T.LineSegments(g, mat)
  rain.frustumCulled = false
  w.scene.add(rain)
  const tint = new T.Color()
  const u = w.skybox.uniforms
  return (s: any, t: number, exterior: boolean) => {
    const { night, sunset } = lighting(s.time, s.d / s.length)
    const cloud = s.cloud
    const curtain = s.rain
    const obscured = Math.max(curtain * (s.y > 30 ? 1 : 0.6), s.wx.fog)
    const flash = w.props.reducedMotion ? 0 : s.wx.flash
    rain.visible = curtain > 0.06
    rain.position.copy(w.camera.position)
    mat.opacity = 0.4 * curtain
    if (rain.visible && !w.props.reducedMotion) {
      for (let i = 1; i < vertices.length; i += 6) {
        vertices[i] = ((((642 + vertices[i - 1] * 12 + vertices[i + 1] * 8 - t * 65) % 91) + 91) % 91) - 45
        vertices[i + 3] = vertices[i] - 1.2
      }
      g.attributes.position.needsUpdate = true
    }
    u.clouds.value = Math.min(1, 0.48 + cloud * 0.47) * (1 - night * 0.63)
    u.stars.value = night * (1 - curtain)
    u.glow.value = 1.1 - 0.75 * night
    u.size.value = 0.041 - 0.019 * night
    u.sunColor.value
      .setHex(0xffe591)
      .lerp(tint.setHex(0xff7943), sunset)
      .lerp(tint.setHex(0x829dff), night)
      .multiplyScalar(1 - cloud * 0.84)
    u.horizon.value
      .setHex(0xffdead)
      .lerp(tint.setHex(0xff8247), sunset)
      .lerp(tint.setHex(0xb2c9de), cloud * 0.81)
      .lerp(tint.setHex(0x273c68), night)
      .lerp(tint.setHex(0xccdef0), Math.max(s.wx.fog * 0.65, flash * 0.57))
    u.top.value
      .setHex(0x2f81ce)
      .lerp(tint.setHex(0x9e668a), sunset)
      .lerp(tint.setHex(0x47647a), cloud)
      .lerp(tint.setHex(0x07142e), night)
      .lerp(tint.setHex(0xb2c9de), Math.max(s.wx.fog * 0.5, flash * 0.48))
    u.sunDir.value.set(0.6, 0.46 - 0.38 * sunset - 0.18 * night, -1).normalize()
    w.sunDir?.copy(u.sunDir.value)
    const fog = w.scene.fog as T.Fog
    fog.color.copy(u.horizon.value)
    fog.far = 5900 - obscured * 4270 - s.wx.fog * 650
    fog.near = 280 - obscured * 200
    w.hemi.intensity =
      (s.lights || exterior ? 2.03 : 1.2) - cloud * 0.31 - night * (exterior ? 0.77 : 0.34) + flash * 1.2
    w.hemi.color.setHex(0xd9ecff).lerp(tint.setHex(0x9daee1), night)
    w.light.intensity = (2.48 - cloud * 1.79) * (1 - night * 0.8)
    w.light.color.copy(u.sunColor.value)
    w.scene.environmentIntensity = 0.48 - 0.29 * night
    return night
  }
}
