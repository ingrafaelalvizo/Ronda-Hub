import * as T from 'three'
import type { Root, World } from '../common/stage'
import { rows, aisle } from './cabin'
import { binFor, binSide, binZ, byBin, luggage } from './galley'
import { batch, gold, ink, night, steel, white } from './jet'
import type { Flight } from './director'

// Each hinged door has a panel, pull and latch. Instance order is also the
// picking map, so a click names the exact bin that was under the pointer.
export function overhead(w: World, cabin: Root, fixed: Root) {
  const b = w.part.bind(w)
  const count = rows.length * 2
  const doors = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), count * 3)
  doors.frustumCulled = false
  cabin.add(doors)
  const hinge = new T.Object3D(),
    part = new T.Object3D(),
    color = new T.Color()
  const angles = new Float32Array(count)
  const bags = Array.from({ length: 5 }, () => {
    const g = w.group(cabin)
    b(g, 0xe38936, 0, 0.15, 0, 0.31, 0.27, 0.47)
    b(g, 0xffbf58, 0, 0.289, 0, 0.32, 0.03, 0.46)
    for (const side of [-1, 1]) {
      b(g, ink, 0, 0.15, 0.16 * side, 0.323, 0.287, 0.043)
      b(g, night, 0, 0.337, 0.074 * side, 0.05, 0.084, 0.025)
    }
    b(g, night, 0, 0.374, 0, 0.05, 0.025, 0.17)
    b(g, white, 0, 0.191, 0, 0.336, 0.081, 0.147)
    for (const side of [-1, 1]) {
      b(g, ink, side * 0.129, 0.156, 0, 0.025, 0.297, 0.488)
    }
    batch(g)
    const hands = w.group(g)
    for (const side of [-1, 1]) {
      b(hands, ink, 0.268, 0.025, side * 0.214, 0.293, 0.114, 0.106).rotation.z = -0.38
      b(hands, 0xffbe8e, 0.092, 0.118, side * 0.238, 0.154, 0.101, 0.066).rotation.z = -0.24
    }
    batch(hands)
    g.userData.hands = hands
    g.visible = false
    return g
  })
  for (let i = 0; i < count; i++) {
    const side = binSide(i),
      z = binZ(i)
    b(fixed, night, side * 2.37, 2.22, z, 0.16, 0.49, 1.15)
    b(fixed, steel, side * 1.93, 2.21, z - 0.558, 0.79, 0.46, 0.034)
    b(fixed, 0xb8d1da, side * 1.93, 1.968, z, 0.89, 0.062, 1.15)
    b(fixed, [0x266987, 0xa45043, 0x219a9b][i % 3], side * 1.91, 2.14, z - 0.25, 0.56, 0.27, 0.44)
    b(fixed, 0x283743, side * 1.59, 2.13, z - 0.25, 0.076, 0.091, 0.21)
  }
  let pressed: number | undefined
  let startX = 0,
    startY = 0
  function pointer(ray: T.Raycaster, x: number, y: number, phase: string, button: number) {
    if (phase === 'cancel') {
      pressed = undefined
      return
    }
    const s = w.s as Flight
    const me = s.a.find((q) => q.id === w.id)
    const bag = bags.find((g) => g.visible && g.userData.floor && ray.intersectObject(g, true).length)
    const hit = bag ? undefined : ray.intersectObject(doors, false)[0]
    const bin = hit && hit.instanceId !== undefined ? Math.floor(hit.instanceId / 3) : -1
    const target = bag ? count + bag.userData.seat : bin
    const use = me && me.seat < 0 && byBin(me, bag ? binFor(bag.userData.seat) : bin)
    w.canvas.style.cursor = use ? 'pointer' : 'grab'
    if (phase === 'down' && button === 0) {
      pressed = use ? target : undefined
      startX = x
      startY = y
    }
    if (Math.hypot(x - startX, y - startY) > 0.035) pressed = undefined
    if (phase === 'up') {
      if (use && pressed === target) {
        if (bag) w.send({ type: 'service', key: 'bag', n: bag.userData.seat })
        else w.send({ type: 'bin', n: bin })
      }
      pressed = undefined
    }
  }
  let last = 0
  function update(s: Flight, t: number) {
    const ease = w.props.reducedMotion ? 1 : 1 - Math.exp(-Math.max(0, t - last) * 12)
    last = t
    const calls = s.jobs.filter((j) => j.kind === luggage)
    for (let i = 0; i < count; i++) {
      const side = binSide(i),
        opened = s.openBins.includes(i)
      const alarm = calls.some((j) => binFor(j.seat) === i)
      const target = opened ? 1.43 : 0.07
      angles[i] += (target - angles[i]) * ease
      hinge.position.set(1.524 * side, 2.455, binZ(i))
      hinge.rotation.z = -side * angles[i]
      hinge.updateMatrix()
      const put = (n: number, x: number, y: number, w: number, h: number, d: number, tint: number) => {
        part.position.set(x * side, y, 0)
        part.scale.set(w, h, d)
        part.updateMatrix()
        doors.setMatrixAt(i * 3 + n, part.matrix.premultiply(hinge.matrix))
        doors.setColorAt(i * 3 + n, color.setHex(tint))
      }
      put(0, 0, -0.244, 0.07, 0.488, 1.132, white)
      put(1, -0.048, -0.353, 0.047, 0.052, 0.29, opened ? ink : steel)
      put(2, -0.045, -0.438, 0.033, 0.035, alarm ? 0.7 : 0.079, alarm ? gold : opened ? 0xf04a34 : 0x259c8b)
    }
    doors.instanceMatrix.needsUpdate = true
    doors.instanceColor!.needsUpdate = true
    bags.forEach((g, i) => {
      const j = calls[i]
      g.visible = !!j
      if (!j) return
      const bin = binFor(j.seat),
        side = binSide(bin)
      const carrier = s.a.find((q) => q.id === j.holder)
      g.userData.seat = j.seat
      g.userData.floor = !carrier && !j.packed
      g.userData.hands.visible = carrier?.id === w.id
      if (carrier) {
        g.position.set(
          carrier.x - Math.sin(carrier.yaw) * 0.62,
          0.996,
          carrier.z - Math.cos(carrier.yaw) * 0.62,
        )
        g.rotation.set(0, carrier.yaw - Math.PI / 2, 0)
      } else {
        g.position.set(
          side * (j.packed ? 1.86 : aisle),
          j.packed ? 2.005 : 0.026,
          binZ(bin) + (j.packed ? 0.23 : 0),
        )
        g.rotation.set(0, j.packed ? 0 : 0.43, 0)
      }
    })
  }
  return { pointer, update }
}
