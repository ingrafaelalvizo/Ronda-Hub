import * as T from 'three'
import type { World } from '../common/stage'
import { place, type Course } from './course'
import { Kit, canvas, neon, solid } from './kit'
import { crates, launchPads, powers, keys, type Power } from './pickups'

// A thick illuminated rim leaves the centre of each box dark so its pictogram reads at speed.
function badge(kind: Power) {
  return canvas(128, 128, (g) => {
    const color = '#' + powers[kind].color.toString(16).padStart(6, '0')
    g.fillStyle = '#14203f'
    g.fillRect(0, 0, 128, 128)
    g.strokeStyle = color
    g.lineWidth = 11
    g.strokeRect(5, 5, 118, 118)
    g.fillStyle = color
    g.shadowBlur = 5
    g.shadowColor = color
    const path =
      kind === 'shield'
        ? 'M64 21 L100 35 L95 79 Q86 95 64 108 Q42 95 33 79 L28 35 Z'
        : kind === 'pulse'
          ? 'M67 14 L30 72 L57 72 L53 115 L98 52 L68 52 Z'
          : 'M64 18 L104 60 L104 82 L64 52 L24 82 L24 60 Z M64 66 L99 93 L99 108 L64 90 L29 108 L29 93 Z'
    g.fill(new Path2D(path))
    g.fillStyle = '#fff'
    if (kind === 'shield') g.fill(new Path2D('M64 32 L88 44 L84 74 Q78 86 64 96 Z'))
  })
}

export function circuit(w: World, c: Course, offset: number) {
  const props = new Kit(),
    paint = new Kit()
  const align = (s: number, lane: number) => {
    const p = place(c, s, lane)
    props.frame.makeRotationFromEuler(new T.Euler(p.grade, p.yaw, p.bank, 'YXZ')).setPosition(p.x, p.y, p.z)
    paint.frame.copy(props.frame)
  }
  for (const { s, x } of launchPads(c)) {
    align(s, x)
    props.box(0x232544, 0, 0.055, 0, 6, 0.14, 7)
    for (const d of [-1, 1]) {
      paint.box(0xff724b, 2.88 * d, 0.14, 0, 0.24, 0.06, 7)
      for (let i = -1; i <= 1; i++)
        paint.box(0xffb228, d * 1.16, 0.16, i * 2.12, 2.88, 0.06, 0.62, { ry: -d * 0.48 })
    }
  }
  for (let i = 0; i < 24; i++) {
    const s = (i / 24) * c.length
    if (s > c.tunnel[0] - 5 && s < c.tunnel[1] + 5) continue
    for (const d of [-1, 1]) {
      align(s, d * 10.5)
      const tone = [0xff477b, 0x28e7eb, 0xffc63c][i % 3]
      props.tube(0x153045, 0, 2.8, 0, 0.065, 5.7)
      paint.box(tone, d * 0.56, 4.22, 0, 1.12, 2.95, 0.09)
      for (const y of [3.6, 4.38]) paint.box(0xffffff, d * 0.56, y, 0.06, 0.24, 1.08, 0.08, { rz: -0.84 * d })
    }
  }
  // Bright floating festival balloons tethered to the course.
  for (let i = 0; i < 9; i++) {
    const s = 35 + (i * c.length) / 9
    if (s > c.tunnel[0] - 25 && s < c.tunnel[1] + 25) continue
    align(s, i % 2 ? -15 : 15)
    const h = 13 + (i % 4) * 2.2,
      tone = [0xf94f3d, 0xfcb624, 0x20c6cd][i % 3]
    props.tube(0x3a4053, 0, h * 0.5, 0, 0.035, h, { sides: 4 })
    props.tube(0x623238, 0, h - 2.8, 0, 0.48, 0.94, { top: 0.85 })
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI) / 6
      props.ball(j % 2 ? tone : 0xfefce8, Math.sin(angle) * 1.72, h, Math.cos(angle) * 1.72, 1.49, 5.9, 1.49)
    }
    props.ball(tone, 0, h, 0, 4.44, 6.45, 4.44)
  }
  props.build(w.scene, solid(0.47), 180)
  paint.build(w.scene, neon(1.45, 2.1), 180, true)
  if (w.opts.mode === 'practice' || w.opts.pickups === 'off') return
  const items = crates(c)
  const geometry = new T.BoxGeometry(1.62, 1.62, 1.62)
  const batches = keys.map((kind) => {
    const faces = items.flatMap((item, i) =>
      item.kind === kind ? [{ ...place(c, item.s, item.x), id: i + offset }] : [],
    )
    const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial({ map: badge(kind) }), faces.length)
    mesh.frustumCulled = false
    mesh.layers.enable(1)
    w.scene.add(mesh)
    return { mesh, faces }
  })
  const obj = new T.Object3D()
  return (time: number, taken: number[]) => {
    for (const { mesh, faces } of batches) {
      let n = 0
      for (const p of faces) {
        if (taken.includes(p.id)) continue
        obj.position.set(p.x, p.y + 1.3 + 0.15 * Math.sin(time * 3 + p.id), p.z)
        obj.rotation.set(0.11, p.yaw + 0.36 * Math.sin(time * 2 + p.id), 0.15 * Math.sin(time * 2), 'YXZ')
        obj.updateMatrix()
        mesh.setMatrixAt(n++, obj.matrix)
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
