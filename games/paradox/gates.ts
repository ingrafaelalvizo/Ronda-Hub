// Portals: a bright rim flush with the wall, a swirling surface and light that spills into the room.
import * as T from 'three'
import type { World } from '../common/stage'
import type { Gate } from './move'
import { softTexture } from './set'
import { hoop } from './shapes'
import { portals } from './theme'

const long = 0.93,
  wide = 0.78,
  most = 8
type Port = {
  root: T.Group
  rim: T.MeshBasicMaterial
  swirl: T.ShaderMaterial
  spill: T.ShaderMaterial
  halo: T.MeshBasicMaterial
  key: string
  age: number
  pulse: number
  link: number
}
const vertex =
  'varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vP = -p.xyz; gl_Position = projectionMatrix * p; }'
const noise = `float h(vec2 v){ return fract(sin(dot(v, vec2(12.98, 78.23))) * 43758.5); }
  float n(vec2 v){ vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }`
export class Gates {
  private ports: Port[] = []
  private z = -0.05
  constructor(
    private w: World,
    private clock: { value: number },
  ) {
    const ring = hoop(1, 0.075, 56),
      dome = new T.SphereGeometry(1, 34, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      fan = new T.PlaneGeometry(1, 1),
      soft = new T.PlaneGeometry(1, 1)
    for (let i = 0; i < most; i++) {
      const root = new T.Group(),
        rim = new T.MeshBasicMaterial(),
        halo = new T.MeshBasicMaterial({
          map: softTexture(),
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      const uniforms = () => ({
        clock,
        tint: { value: new T.Color() },
        other: { value: new T.Color() },
        link: { value: 0 },
        pulse: { value: 0 },
      })
      const swirl = new T.ShaderMaterial({
        uniforms: uniforms(),
        vertexShader: vertex,
        fragmentShader: `varying vec2 vUv; varying vec3 vN, vP; uniform float clock, link, pulse; uniform vec3 tint, other; ${noise}
          void main(){ float a = vUv.x * 6.2832, r = 1. - vUv.y; float turn = a + r * 5. - clock * 1.7;
            float s = n(vec2(cos(turn), sin(turn)) * 2.4 + r * 3.) * .65 + n(vec2(cos(turn * 1.), sin(turn)) * 6. - clock * .6) * .35;
            float edge = 1. - abs(dot(normalize(vN), normalize(vP))); vec3 deep = mix(tint * .1, other * .75, link * smoothstep(.75, .1, r));
            vec3 c = mix(deep, tint * 1.5, smoothstep(.42, .75, s) * (.45 + r * .7)) + tint * pow(r, 5.) * 1.5 + tint * edge * .55 + vec3(pulse) * .8;
            gl_FragColor = vec4(c, 1.); }`,
      })
      const spill = new T.ShaderMaterial({
        uniforms: uniforms(),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        vertexShader: vertex,
        fragmentShader: `varying vec2 vUv; uniform float clock, link, pulse; uniform vec3 tint, other; ${noise}
          void main(){ float y = vUv.y, x = (vUv.x - .5) * 2.; float open = mix(.52, 1., y); float side = smoothstep(open, open * .55, abs(x));
            float ray = .55 + .45 * n(vec2(x / open * 7., clock * .5)); float fall = pow(1. - y, 2.4);
            vec3 c = mix(tint, other, link * y * .8) * side * ray * fall * (.35 + link * .5 + pulse * 1.5); gl_FragColor = vec4(c, 1.); }`,
      })
      const a = new T.Mesh(ring, rim),
        b = new T.Mesh(dome, swirl),
        c = new T.Mesh(fan, spill),
        d = new T.Mesh(soft, halo)
      // Local y is the portal normal, x the opening, z the depth.
      a.rotation.x = Math.PI / 2
      a.scale.set(long, wide, 1)
      a.position.y = 0.03
      b.scale.set(long, 0.17, wide)
      c.position.set(0, 0.75, 0.1)
      c.scale.set(3.6, 1.5, 1)
      d.position.set(0, 0.35, 0.5)
      d.scale.set(4.6, 3.4, 1)
      c.renderOrder = 41
      d.renderOrder = 42
      root.add(a, b, c, d)
      root.visible = false
      w.scene.add(root)
      this.ports.push({ root, rim, swirl, spill, halo, key: '', age: 0, pulse: 0, link: 0 })
    }
  }
  pulse(owner: number, side: number) {
    const p = this.ports[owner * 2 + side]
    if (p) p.pulse = 1
  }
  update(gates: Gate[], dt: number, t: number) {
    for (const p of this.ports) p.root.visible = false
    for (const g of gates) {
      const p = this.ports[g.owner * 2 + g.side]
      if (!p) continue
      const key = g.x + ',' + g.y + ',' + g.nx
      if (p.key !== key) {
        p.key = key
        p.age = 0
        p.pulse = 1
      }
      p.age += dt
      p.pulse *= Math.exp(-dt * 6)
      p.link += ((g.to ? 1 : 0) - p.link) * (1 - Math.exp(-dt * 8))
      const [mine, twin] = g.side ? [...portals[g.owner]].reverse() : portals[g.owner]
      const k = Math.min(1, p.age * 5),
        grow = 1 - (1 - k) ** 3 * Math.cos(k * 7),
        beat = 1 + Math.sin(t * 3 + g.side * 2) * 0.012 + p.pulse * 0.07
      p.root.visible = true
      p.root.position.set(g.x, g.y, this.z)
      p.root.rotation.z = Math.atan2(g.ny, g.nx) - Math.PI / 2
      p.root.scale.set(grow * beat, 1 + p.pulse * 0.9, grow * beat)
      p.rim.color.setHex(mine).multiplyScalar(2.1 + p.pulse * 3)
      p.halo.color.setHex(mine)
      p.halo.opacity = (0.17 + p.link * 0.1 + p.pulse * 0.4) * k
      for (const m of [p.swirl, p.spill]) {
        m.uniforms.tint.value.setHex(mine)
        m.uniforms.other.value.setHex(twin)
        m.uniforms.link.value = p.link
        m.uniforms.pulse.value = p.pulse
      }
      if (Math.random() < dt * (g.to ? 9 : 4)) {
        const o = (Math.random() - 0.5) * 1.7
        this.w.fx.emit(g.x - g.ny * o, g.y + g.nx * o, this.z + (Math.random() - 0.5), {
          sprite: 'glow',
          n: 1,
          color: mine,
          size: 0.09,
          grow: 0.2,
          life: 0.9,
          speed: 0.9,
          dir: [g.nx, g.ny, 0],
          spread: 0.35,
          gravity: 0,
          drag: 1,
          add: 1,
          hdr: 2.6,
        })
      }
    }
    for (const p of this.ports) if (!p.root.visible) p.key = ''
  }
}
