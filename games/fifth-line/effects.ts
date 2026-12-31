import * as T from 'three'
import { add, v, clamp, len, sub, unit, course, RADIUS } from './shared'
import type { Actor, Vec, Shot } from './shared'

/** Short, pooled 3D streaks and chips. No simulation work or allocations in the idle case. */
export function effects(scene: T.Scene, overlay: T.Scene) {
  const kit = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 256)
  kit.frustumCulled = false
  kit.count = 0
  scene.add(kit)
  const chip = new T.Object3D()
  const particles: {
    at: number
    life: number
    p: Vec
    vel: Vec
    size: number
    color: T.Color
    shard: boolean
  }[] = []
  const ribbons = new Float32Array(48 * 6)
  const field = new T.BufferGeometry()
  field.setAttribute('position', new T.BufferAttribute(ribbons, 3))
  const rush = new T.LineSegments(
    field,
    new T.LineBasicMaterial({ color: 0xf1fffb, transparent: true, opacity: 0.65, depthTest: false }),
  )
  rush.frustumCulled = false
  overlay.add(rush)
  const stars = [0xffde32, 0xff5429, 0x37ffdc, 0xfffdd4, 0xff3474]
  const tracerSet = Array.from({ length: 12 }, () => {
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.038, 0.016, 1, 7),
      new T.MeshBasicMaterial({ color: 0xfff6a2, transparent: true, depthWrite: false, fog: false }),
    )
    scene.add(beam)
    const trail = new T.Mesh(
      new T.CylinderGeometry(0.1, 0.033, 1, 7),
      new T.MeshBasicMaterial({
        color: 0xff8127,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    )
    scene.add(trail)
    const slug = new T.Mesh(
      new T.SphereGeometry(0.082, 7, 6),
      new T.MeshBasicMaterial({ color: 0xfffeeb, fog: false }),
    )
    scene.add(slug)
    beam.visible = false
    return { beam, trail, slug, source: new T.Vector3(), delta: new T.Vector3(), at: 0 }
  })
  let idx = 0
  const up = new T.Vector3(0, 1, 0)
  function trace(at: number, p: Vec, q: Vec) {
    const slot = tracerSet[idx++ % tracerSet.length]
    slot.at = at
    slot.beam.visible = true
    slot.source.copy(p)
    slot.delta.subVectors(q, p)
    slot.beam.quaternion.setFromUnitVectors(up, slot.delta.clone().normalize())
    slot.trail.quaternion.copy(slot.beam.quaternion)
  }
  function pop(at: number, event: Shot, quiet: boolean) {
    if (!event.end || !event.start || (!event.hit && len(sub(event.end, event.start)) > 359)) return
    const n = quiet ? 3 : event.kill ? 74 : event.hit ? 23 : 11
    const axis = unit(sub(event.start, event.end))
    for (let i = 0; i < n; i++) {
      const theta = Math.random() * Math.PI * 2
      const velocity = add(
        v(Math.cos(theta), Math.random() * 2 - 0.5, Math.sin(theta)),
        axis,
        event.kill ? 0.35 : 1,
      )
      const size = (event.kill ? 0.12 : 0.052) * (0.5 + Math.random())
      particles.push({
        at,
        life: (event.kill ? 670 : 310) * (0.6 + Math.random() * 0.75),
        p: add(event.end, axis, 0.12),
        vel: { x: velocity.x * 4.7, y: velocity.y * 5, z: velocity.z * 4.7 },
        size,
        color: new T.Color(event.kill ? stars[i % 5] : event.head ? 0xff7c27 : 0xffe56b),
        shard: !!event.kill && i % 3 > 0,
      })
    }
    if (particles.length > 256) particles.splice(0, particles.length - 256)
  }
  function draw(now: number, who: Actor, energy: number, aspect: number) {
    for (const { beam, trail, slug, source, delta, at } of tracerSet) {
      const age = now - at
      beam.visible = trail.visible = age < 340 && at > 0
      slug.visible = false
      if (beam.visible) {
        const range = delta.length()
        const front = clamp(0.12 + age / clamp(70 + range * 1.05, 90, 186), 0, 1)
        const tail = clamp((age - 88) / 252, 0, 1)
        slug.visible = front < 1
        slug.position.copy(source).addScaledVector(delta, front)
        slug.scale.setScalar(clamp(range * 0.019, 1, 2.4))
        beam.material.opacity = 1 - clamp((age - 122) / 218, 0, 1)
        trail.material.opacity = 0.79 * beam.material.opacity
        beam.scale.y = trail.scale.y = (front - tail) * range
        beam.position.copy(source).addScaledVector(delta, (front + tail) * 0.5)
        trail.position.copy(beam.position)
      }
    }
    let drawn = 0
    for (let j = particles.length - 1; j >= 0; j--) {
      const p = particles[j],
        age = now - p.at
      if (age > p.life || age < 0) {
        particles.splice(j, 1)
        continue
      }
      const f = age / p.life,
        s = age * 0.001
      chip.position.copy(add(p.p, p.vel, s))
      chip.position.y -= s * s * 10.8
      const size = p.size * (1 - f * f)
      chip.scale.set(size * 0.43, size * (p.shard ? 1 : 2), size * (p.shard ? 0.85 : 0.36))
      chip.rotation.set(11 * s + j, 7 * s, 16 * s + j)
      chip.updateMatrix()
      kit.setMatrixAt(drawn, chip.matrix)
      kit.setColorAt(drawn++, p.color)
    }
    kit.count = drawn
    if (drawn) {
      kit.instanceMatrix.needsUpdate = true
      if (kit.instanceColor) kit.instanceColor.needsUpdate = true
    }
    rush.visible = energy > 0.08
    if (!rush.visible) return
    rush.material.opacity = 0.18 + energy * 0.57
    rush.material.color.set(who.boosting ? 0x80ffde : 0xfff2bc)
    for (let j = 0; j < 48; j++) {
      const angle = j * 2.4
      const fraction = (now / 285 + j * 0.347) % 1
      const r = 0.52 + fraction * 0.27
      const x = Math.cos(angle) * 0.94 * aspect,
        y = Math.sin(angle) * 0.94
      const end = r + energy * (0.03 + 0.15 * fraction)
      field.attributes.position.setXYZ(j * 2, x * r, y * r, -1)
      field.attributes.position.setXYZ(j * 2 + 1, x * end, y * end, -1)
    }
    field.attributes.position.needsUpdate = true
  }
  return { trace, pop, draw }
}

export function tether(scene: T.Scene, tint: number) {
  const tip = new T.Mesh(new T.OctahedronGeometry(0.33), new T.MeshBasicMaterial({ color: tint }))
  const core = new T.InstancedMesh(
    new T.CylinderGeometry(0.014, 0.014, 1, 6),
    new T.MeshBasicMaterial({ color: tint }),
    12,
  )
  core.frustumCulled = false
  const link = new T.Object3D()
  const base = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    step = new T.Vector3()
  const outer = new T.Mesh(
    new T.TorusGeometry(0.46, 0.07, 6, 16),
    new T.MeshBasicMaterial({ color: 0xfff7de }),
  )
  const pulse = new T.Mesh(
    new T.CylinderGeometry(0.055, 0.029, 0.66, 6),
    new T.MeshBasicMaterial({ color: 0xfbffbf }),
  )
  const up = new T.Vector3(0, 1, 0),
    delta = new T.Vector3()
  scene.add(tip, core, pulse, outer)
  let on = 0
  return (
    time: number,
    camera: T.Camera,
    position: Vec | null,
    side: number,
    boost: boolean,
    length: number,
  ) => {
    if (!tip.visible || !on) on = time
    tip.visible = core.visible = outer.visible = pulse.visible = !!position
    if (!position) return
    const progress = clamp((time - on) / 85, 0.05, 1)
    base
      .set(0.34 * side, -0.32, -0.4)
      .applyQuaternion(camera.quaternion)
      .add(camera.position)
    delta.subVectors(position, base).multiplyScalar(progress)
    tip.position.copy(base).add(delta)
    outer.position.copy(tip.position)
    outer.quaternion.copy(camera.quaternion)
    outer.scale.setScalar(1 + Math.sin((time - on) * 0.009) * 0.14)
    tip.rotation.y = time * 0.011
    const sag = clamp((length * progress - delta.length() - 0.5) * 0.55, 0, 3)
    const t = 1 - (((time - on) * (boost ? 0.004 : 0.002)) % 1)
    pulse.position.copy(base).addScaledVector(delta, t)
    pulse.position.y -= 4 * t * (1 - t) * sag
    from.copy(base)
    core.count = sag > 0 ? 12 : 1
    for (let i = 1; i <= core.count; i++) {
      const f = i / core.count
      to.copy(base).addScaledVector(delta, f)
      to.y -= 4 * f * (1 - f) * sag
      step.subVectors(to, from)
      link.scale.y = step.length() + 0.01
      link.quaternion.setFromUnitVectors(up, step.normalize())
      link.position.lerpVectors(from, to, 0.5)
      link.updateMatrix()
      core.setMatrixAt(i - 1, link.matrix)
      if (t <= i / core.count && t > (i - 1) / core.count) pulse.quaternion.copy(link.quaternion)
      from.copy(to)
    }
    core.instanceMatrix.needsUpdate = true
  }
}

/** The hit plane, orientation and radius are shared with the server. */
export function circuit(scene: T.Scene) {
  const hoops = [true, false].map((active) => {
    const group = new T.Group()
    const band = (r: number, t: number, color: number, opacity = 1) => {
      const mesh = new T.Mesh(
        new T.TorusGeometry(r, t, 7, 80),
        new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }),
      )
      group.add(mesh)
      return mesh
    }
    const trim = band(RADIUS, 0.17, 0xcfff41, active ? 1 : 0.45)
    if (active) {
      band(RADIUS + 0.23, 0.075, 0x132443)
      band(RADIUS - 0.22, 0.044, 0xffffff)
      band(RADIUS, 0.49, 0xcbff35, 0.21)
      const geometry = new T.ConeGeometry(0.42, 0.7, 3)
      const dark = new T.MeshBasicMaterial({ color: 0x132443 })
      const bright = new T.MeshBasicMaterial({ color: 0xffffff })
      const arrows = new T.Group()
      group.add(arrows)
      for (let i = 0; i < 12; i++) {
        const angle = (i / 6) * Math.PI
        const arrow = new T.Mesh(geometry, i % 3 ? dark : bright)
        arrow.rotation.z = angle + Math.PI
        arrow.position.set(-Math.sin(angle) * RADIUS, Math.cos(angle) * RADIUS, 0)
        arrows.add(arrow)
      }
    }
    group.visible = false
    scene.add(group)
    return { group, trim }
  })
  return (trial: Actor['trial'], t: number, animate: boolean) => {
    hoops.forEach(({ group, trim }, i) => {
      const index = (trial?.gate ?? -2) + i
      const target = course[index]
      group.visible = !!target
      if (!target) return
      group.position.copy(target.p)
      group.rotation.y = Math.atan2(target.normal.x, target.normal.z)
      trim.material.color.setHex(i ? 0xffffff : index === course.length - 1 ? 0xff9a24 : 0xcfff41)
      if (!i) group.children.at(-1)!.rotation.z = animate ? t * 0.00054 : 0
    })
  }
}
