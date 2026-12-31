import * as T from 'three'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { lighting } from './plans'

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
    const obscured = curtain * (s.y > 30 ? 1 : 0.6)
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
    u.top.value
      .setHex(0x2f81ce)
      .lerp(tint.setHex(0x9e668a), sunset)
      .lerp(tint.setHex(0x47647a), cloud)
      .lerp(tint.setHex(0x07142e), night)
    u.sunDir.value.set(0.6, 0.46 - 0.38 * sunset - 0.18 * night, -1).normalize()
    w.sunDir?.copy(u.sunDir.value)
    const fog = w.scene.fog as T.Fog
    fog.color.copy(u.horizon.value)
    fog.far = 5900 - obscured * 4270
    fog.near = 280 - obscured * 200
    w.hemi.intensity = (s.lights || exterior ? 2.03 : 1.2) - cloud * 0.31 - night * (exterior ? 0.77 : 0.34)
    w.hemi.color.setHex(0xd9ecff).lerp(tint.setHex(0x9daee1), night)
    w.light.intensity = (2.48 - cloud * 1.79) * (1 - night * 0.8)
    w.light.color.copy(u.sunColor.value)
    w.scene.environmentIntensity = 0.48 - 0.29 * night
    return night
  }
}
