import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import type { Unit, V } from './map'
import type { Strike } from './server'

const most = 1500,
  up = new T.Vector3(0, 1, 0)
type Flash = {
  a: T.Vector3
  b: T.Vector3
  born: number
  life: number
  color: number
  size: number
  forks: number
}
// Every cable, spark and bolt in the storm shares one camera-facing ribbon mesh.
export function electric(w: World) {
  const position = new T.BufferAttribute(new Float32Array(most * 12), 3).setUsage(T.DynamicDrawUsage),
    color = new T.BufferAttribute(new Float32Array(most * 12), 3).setUsage(T.DynamicDrawUsage),
    index = new Uint16Array(most * 6)
  for (let i = 0; i < most; i++)
    index.set(
      [0, 1, 2, 2, 1, 3].map((k) => k + i * 4),
      i * 6,
    )
  const g = new T.BufferGeometry()
  g.setAttribute('position', position)
  g.setAttribute('color', color)
  g.setIndex(new T.BufferAttribute(index, 1))
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 12
  w.scene.add(mesh)
  const flashes: Flash[] = [],
    ink = new T.Color(),
    along = new T.Vector3(),
    side = new T.Vector3(),
    mid = new T.Vector3(),
    p = new T.Vector3(),
    q = new T.Vector3()
  let used = 0
  function quad(a: T.Vector3, b: T.Vector3, size: number, c: T.Color) {
    if (used >= most) return
    along.subVectors(b, a)
    mid.addVectors(a, b).multiplyScalar(0.5).sub(w.camera.position)
    side.crossVectors(along, mid)
    const l = side.length()
    if (l < 1e-5) return
    // Distant lines keep about a pixel of width so they never flicker away.
    // Close ends taper, so a cable held in the hand stays thin on screen.
    const eye = w.camera.position,
      wide = (d: number) => Math.max(size * Math.min(1, 0.1 + d * d * 0.05), d * 0.0011) / l,
      wa = wide(a.distanceTo(eye)),
      wb = wide(b.distanceTo(eye))
    along.multiplyScalar(0.04)
    const v = used * 4
    position.setXYZ(v, a.x - side.x * wa - along.x, a.y - side.y * wa - along.y, a.z - side.z * wa - along.z)
    position.setXYZ(
      v + 1,
      a.x + side.x * wa - along.x,
      a.y + side.y * wa - along.y,
      a.z + side.z * wa - along.z,
    )
    position.setXYZ(
      v + 2,
      b.x - side.x * wb + along.x,
      b.y - side.y * wb + along.y,
      b.z - side.z * wb + along.z,
    )
    position.setXYZ(
      v + 3,
      b.x + side.x * wb + along.x,
      b.y + side.y * wb + along.y,
      b.z + side.z * wb + along.z,
    )
    for (let i = 0; i < 4; i++) color.setXYZ(v + i, c.r, c.g, c.b)
    used++
  }
  // A jagged line with a hot core and a wide halo. `rough` is the sideways jump in metres.
  function arc(a: V, b: V, hex: number, size: number, rough: number, power = 1, forks = 0, steps = 0) {
    const from = new T.Vector3(a.x, a.y, a.z),
      to = new T.Vector3(b.x, b.y, b.z),
      l = from.distanceTo(to),
      n = steps || clamp(Math.ceil(l / 1.6), 3, 26)
    const u = new T.Vector3().subVectors(to, from).normalize(),
      s = new T.Vector3()
        .crossVectors(u, Math.abs(u.y) > 0.9 ? w.camera.up.clone().set(1, 0, 0) : up)
        .normalize(),
      r = new T.Vector3().crossVectors(u, s)
    p.copy(from)
    for (let i = 1; i <= n; i++) {
      const k = i / n,
        wide = rough * Math.sin(Math.PI * Math.min(k, 0.97))
      q.lerpVectors(from, to, k)
      if (i < n)
        q.addScaledVector(s, (Math.random() - 0.5) * 2 * wide).addScaledVector(
          r,
          (Math.random() - 0.5) * 2 * wide,
        )
      quad(p, q, size * 5, ink.setHex(hex).multiplyScalar(0.2 * power))
      quad(
        p,
        q,
        size,
        ink
          .setHex(hex)
          .lerp(new T.Color(1, 1, 1), 0.62)
          .multiplyScalar(2.6 * power),
      )
      if (forks && i > 1 && Math.random() < forks / n) {
        const end = q.clone().addScaledVector(s, (Math.random() - 0.5) * l * 0.32)
        end.y -= Math.random() * l * 0.16
        const keep = q.clone()
        arc(keep, end, hex, size * 0.45, rough * 0.5, power * 0.6, 0, 5)
        q.copy(keep)
      }
      p.copy(q)
    }
  }
  // Ground circles: fill shows the time left before the bolt.
  const rings: { m: T.Mesh; u: Record<string, T.IUniform> }[] = []
  function ring(i: number) {
    if (!rings[i]) {
      const u = { time: { value: 0 }, fill: { value: 0 }, tint: { value: new T.Color() }, calm: { value: 0 } }
      const m = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          uniforms: u,
          vertexShader: `varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `
            varying vec2 p; uniform float time, fill, calm; uniform vec3 tint;
            void main(){
              float r=length(p), a=atan(p.y,p.x);
              if(r>1.) discard;
              float edge=smoothstep(.9,.94,r)*(1.-smoothstep(.97,1.,r));
              float dash=step(.35,fract(a*2.5465+time*(1.-calm)*.6));
              float inner=smoothstep(fill-.04,fill,r)*(1.-smoothstep(fill,fill+.015,r));
              float body=(1.-step(fill,r))*(.16+.2*fill);
              float spokes=pow(abs(sin(a*7.+sin(r*13.-time*9.)*1.1)),26.)*(1.-r)*(1.-calm);
              float v=edge*(.7+.9*dash)+inner*1.1+body+spokes*.8*fill;
              gl_FragColor=vec4(tint*(1.+fill),v);
            }`,
        }),
      )
      m.rotation.x = -Math.PI / 2
      m.renderOrder = 8
      w.scene.add(m)
      rings[i] = { m, u }
    }
    return rings[i]
  }
  // Compile the circle shader while the map loads, not on the first strike.
  ring(0).m.scale.setScalar(0)
  const glow = new T.PointLight(0x9fdcff, 0, 60, 1.4)
  w.scene.add(glow)
  let light = 0
  const heart = new T.PointLight(0x7df3ff, 0, 15, 1.6)
  w.scene.add(heart)
  const core = new T.Group(),
    shell = new T.Mesh(
      new T.IcosahedronGeometry(0.3, 1),
      new T.MeshBasicMaterial({
        color: new T.Color(0x3fd9ff).multiplyScalar(1.5),
        wireframe: true,
        fog: false,
      }),
    ),
    orb = new T.Mesh(
      new T.SphereGeometry(0.2, 20, 14),
      new T.MeshBasicMaterial({ color: new T.Color(0xc8fbff).multiplyScalar(2.6), fog: false }),
    ),
    pillar = new T.Mesh(
      new T.CylinderGeometry(0.16, 0.42, 46, 12, 1, true).translate(0, 23, 0),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: { tint: { value: new T.Color(0x59eaff) }, near: { value: 1 } },
        vertexShader: `varying float h; void main(){ h=position.y/46.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying float h; uniform vec3 tint; uniform float near; void main(){ gl_FragColor=vec4(tint,.34*near*pow(1.-h,1.6)); }`,
      }),
    )
  core.add(shell, orb)
  w.scene.add(core, pillar)
  const aqua = new T.Color(0x59eaff),
    hot = new T.Color(0xff8a3c)
  return {
    arc,
    // A full bolt from the clouds, with branches and arcs along the street.
    bolt(at: V, links: V[] | undefined, hex: number, now: number) {
      const top = new T.Vector3(
        at.x + (Math.random() - 0.5) * 22,
        at.y + 62,
        at.z + (Math.random() - 0.5) * 22,
      )
      const quiet = w.props.reducedMotion
      flashes.push({
        a: top,
        b: new T.Vector3(at.x, at.y, at.z),
        born: now,
        life: quiet ? 0.35 : 0.55,
        color: hex,
        size: 0.17,
        forks: 7,
      })
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + Math.random(),
          r = 2.6 + Math.random() * 3
        flashes.push({
          a: new T.Vector3(at.x, at.y + 0.25, at.z),
          b: new T.Vector3(at.x + Math.sin(a) * r, at.y + 0.12, at.z + Math.cos(a) * r),
          born: now,
          life: 0.4 + Math.random() * 0.25,
          color: hex,
          size: 0.04,
          forks: 1,
        })
      }
      for (const l of links ?? [])
        flashes.push({
          a: new T.Vector3(at.x, at.y + 0.2, at.z),
          b: new T.Vector3(l.x, l.y - 0.5, l.z),
          born: now,
          life: 0.75,
          color: 0x8ffcff,
          size: 0.06,
          forks: 3,
        })
      glow.color.setHex(hex)
      glow.position.set(at.x, at.y + 5, at.z)
      light = quiet ? 60 : 900
    },
    spark(a: V, b: V, hex: number, now: number, life = 0.25, size = 0.03) {
      flashes.push({
        a: new T.Vector3(a.x, a.y, a.z),
        b: new T.Vector3(b.x, b.y, b.z),
        born: now,
        life,
        color: hex,
        size,
        forks: 1,
      })
    },
    marks(list: Strike[], now: number, clock: number, team: number, id: string, flood: number) {
      list.forEach((s, i) => {
        const { m, u } = ring(i),
          mine = s.owner === id || s.team === team,
          fill = clamp((now - s.born) / (s.at - s.born), 0, 1)
        m.visible = true
        m.position.set(s.x, Math.max(s.y, s.y < 0.6 ? flood : 0) + 0.06, s.z)
        m.scale.setScalar(s.r)
        u.time.value = clock
        u.fill.value = fill
        u.calm.value = Number(!!w.props.reducedMotion)
        const hex = !s.owner ? 0xb99cff : mine ? 0x4fe6ff : 0xff5b32
        u.tint.value.setHex(hex)
        // A thin leader climbs to the clouds as the circle fills.
        arc(
          { x: s.x, y: s.y + 0.1, z: s.z },
          { x: s.x, y: s.y + 5 + fill * 40, z: s.z },
          hex,
          0.018 + fill * 0.03,
          0.12,
          0.25 + fill * 0.75,
          0,
          12,
        )
      })
      for (let i = list.length; i < rings.length; i++) if (rings[i]) rings[i].m.visible = false
    },
    cable(from: V, u: Unit, hex: number) {
      const to = { x: u.hx, y: u.hy, z: u.hz },
        fresh = clamp((u.hook - 1.55) / 0.35, 0, 1)
      arc(from, to, hex, 0.022, 0.05 + fresh * 0.7, 1.1)
      for (let i = 0; i < 2; i++)
        arc(
          to,
          { x: to.x + Math.random() - 0.5, y: to.y + Math.random() - 0.5, z: to.z + Math.random() - 0.5 },
          hex,
          0.012,
          0.12,
          0.8,
          0,
          3,
        )
    },
    // Resting, flying or carried core. `mine` draws it near the left hand.
    core(at: V | null, carried: boolean, mine: boolean, friend: boolean, clock: number, quiet: boolean) {
      core.visible = !!at
      pillar.visible = !!at && !mine
      heart.intensity = 0
      if (!at) return
      const spin = quiet ? 0 : clock
      core.position.set(at.x, at.y, at.z)
      core.scale.setScalar(mine ? 0.25 : carried ? 0.8 : 1.25 + (quiet ? 0 : 0.07 * Math.sin(clock * 7)))
      shell.rotation.set(spin * 1.7, spin * 2.3, 0)
      const tone = carried && !friend ? hot : aqua
      ;(shell.material as T.MeshBasicMaterial).color.copy(tone).multiplyScalar(1.7)
      ;(pillar.material as T.ShaderMaterial).uniforms.tint.value.copy(tone)
      pillar.position.set(at.x, at.y, at.z)
      // The beam is a long-range marker, so it thins out up close.
      ;(pillar.material as T.ShaderMaterial).uniforms.near.value = clamp(
        (pillar.position.distanceTo(w.camera.position) - 3) / 20,
        0.18,
        1,
      )
      heart.color.copy(tone)
      heart.position.copy(core.position)
      heart.intensity = mine ? 5 : 30
      const reach = mine ? 0.13 : carried ? 0.8 : 1.15,
        hex = tone.getHex()
      for (let i = 0; i < (quiet ? 2 : 5); i++) {
        const a = Math.random() * 6.3,
          y = (Math.random() - 0.5) * 1.6
        arc(
          at,
          { x: at.x + Math.sin(a) * reach, y: at.y + y * reach, z: at.z + Math.cos(a) * reach },
          hex,
          mine ? 0.0022 : 0.013,
          reach * 0.16,
          1,
          0,
          5,
        )
      }
    },
    update(dt: number, now: number) {
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i],
          k = (now - f.born) / f.life
        if (k >= 1 || k < -1) {
          flashes.splice(i, 1)
          continue
        }
        // Two restrikes, then a fade.
        const beat = w.props.reducedMotion ? 1 - k : (1 - k) * (k > 0.22 && k < 0.32 ? 0.25 : 1)
        arc(f.a, f.b, f.color, f.size * (1 - k * 0.6), f.a.distanceTo(f.b) * 0.055, beat * 1.4, f.forks)
      }
      light *= Math.exp(-dt * 8)
      glow.intensity = light
      g.setDrawRange(0, used * 6)
      position.needsUpdate = color.needsUpdate = true
      mesh.visible = used > 0
      used = 0
    },
  }
}
