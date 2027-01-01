// Ground-hugging cloud banks and a silent visitor. No colliders, navigation or target markers.
import * as T from 'three'
import { Clay, clayMaterial, free, solid } from './clay'
import { hero } from './heroes'
import type { View } from './sim'

export const gust = (t: number) => 0.5 + 0.29 * Math.sin(t * 0.48) + 0.21 * Math.sin(t * 1.13)

function apparition() {
  // Bake a distorted field suit into a single mesh. Its arms hang too low and the visor is empty.
  const r = hero('tech'),
    suit = new Clay()
  r.root.scale.set(1.08, 1.23, 1.08)
  r.head.rotation.set(-0.035, 0.05, -0.24)
  r.chest.rotation.z = 0.057
  r.arms.forEach((arm, i) => {
    arm.up.scale.y = 1.39
    arm.up.rotation.z = i ? 0.095 : -0.12
  })
  const face = new Clay()
  face.ball(0x05060b, 0, 0.178, -0.088, 0.311, 0.226, 0.284, { rough: 1 })
  solid(r.head, face, r.material, false)
  r.root.updateMatrixWorld(true)
  r.root.traverseVisible((o) => {
    if (!(o instanceof T.Mesh)) return
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld)
    const colors = g.getAttribute('color')
    for (let i = 0; i < colors.count; i++) {
      const shade = colors.getY(i)
      colors.setXYZ(i, shade * 0.26, shade * 0.32, shade * 0.33)
      g.getAttribute('surf').setZ(i, 0)
    }
    suit.mesh(g, 0xffffff, 0, 0, 0)
    g.dispose()
  })
  const eyes = new Clay()
  for (const s of [-1, 1]) eyes.ball(0xffffff, s * 0.071, 0.184, -0.22, 0.07, 0.049, 0.032, { glow: 8 })
  const lights = eyes.build().applyMatrix4(r.head.matrixWorld)
  suit.mesh(lights, 0xffffff, 0, 0, 0)
  lights.dispose()
  free(r.root)
  const skin = clayMaterial({ rim: 0.045, detail: 0.88, haze: 0.57 })
  skin.alphaHash = true
  return new T.Mesh(suit.build(), skin)
}

function banks() {
  // One instanced draw for all the windblown layers. Dissolve close to the camera.
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { tint: { value: new T.Color() }, time: { value: 0 }, dense: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      varying float strength;
      varying float seed;
      void main(){
        vec4 center = modelViewMatrix * instanceMatrix[3];
        float d = length(center.xyz);
        seed = instanceMatrix[1].y * 20.;
        strength = smoothstep(8.,17.,d) * (1. - smoothstep(32.,45.,d));
        center.xy += position.xy * vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        vUv = uv;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float strength;
      varying float seed;
      uniform float time;
      uniform vec3 tint;
      uniform float dense;
      float h(vec2 p) { vec3 q = fract(p.xyx*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n(vec2 p){
        vec2 a=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(h(a),h(a+vec2(1,0)),f.x), mix(h(a+vec2(0,1)),h(a+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec2 p = vUv * vec2(6.,3.) + vec2(seed - time*.24,seed + time*.033);
        float w = .68 * n(p) + .32 * n(2.2*p+time*.09);
        float fade = 1.-smoothstep(.08,.52,length(vUv-.5));
        gl_FragColor = vec4(tint, fade * strength * min(.72, smoothstep(.18,.81,w) * .26 * dense));
      }`,
  })
  const clouds = new T.InstancedMesh(new T.PlaneGeometry(), material, 64)
  clouds.frustumCulled = false
  clouds.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return clouds
}

export class Exterior {
  root = new T.Group()
  private watcher = apparition()
  private clouds = banks()
  private frame = new T.Matrix4()
  constructor() {
    this.root.add(this.watcher, this.clouds)
    this.root.visible = false
  }
  update(
    show: boolean,
    v: View,
    camera: T.Vector3,
    tint: T.Color,
    lift: number,
    height: (x: number, z: number) => number,
    reduced: boolean,
    low: boolean,
    dense = 1,
  ) {
    this.root.visible = show
    if (!show) return
    const a = v.watcher,
      model = this.watcher
    model.visible = !!a
    if (a) {
      model.position.set(a.x, a.y + lift, a.z)
      model.rotation.y = a.yaw
      model.material.opacity = a.opacity
    }
    const fog = this.clouds
    fog.visible = !low
    if (low) return
    const t = reduced ? 0 : v.t
    const wind = 1.6 * t - 1.1 * Math.cos(t * 0.48) - 0.34 * Math.cos(t * 1.13)
    fog.material.uniforms.time.value = t
    fog.material.uniforms.dense.value = dense
    fog.material.uniforms.tint.value.copy(tint).multiplyScalar(1.34)
    fog.count = 0
    const i = Math.round((camera.x - wind) / 12),
      j = Math.round(camera.z / 12)
    for (let x = i - 4; x <= i + 4; x++)
      for (let z = j - 4; z <= j + 4; z++) {
        const s = Math.sin(x * 7.891 + z * 3.44)
        const px = x * 12 + wind + s * 3,
          pz = z * 12 + Math.cos(x * 0.43 + z) * 4
        const d = Math.hypot(camera.x - px, camera.z - pz)
        if (d >= 45 || d <= 8) continue
        const y = height(px, pz) + lift + 1.1 + s * 1.05
        this.frame.makeScale(23 + 6 * s, 6.4 + 2.6 * s, 1).setPosition(px, y, pz)
        fog.setMatrixAt(fog.count++, this.frame)
      }
    fog.instanceMatrix.needsUpdate = true
  }
  close() {
    free(this.root)
  }
}
