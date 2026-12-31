import * as T from 'three'
import type { World } from '../common/stage'
import { foodInfo, isKind, kinds, species, type Kind, type Food } from './data'
import { sight, yacht } from './dive'
import { divingSuit, leg, maskCamera } from './diver'
import { skin } from './forge'
import type { Body } from './move'
import type { Full } from './scene'
import type { Climate } from './sea'
import { harpoon, researchBoat } from './vessel'
import { floor, snowLine } from './world'

type Subject = Kind | Food
export const subjectName = (s?: Subject) =>
  !s ? 'Seascape' : isKind(s) ? species[s].name : s === 'sardine' ? 'Sardines' : foodInfo[s].name
type Shot = { seq: number; subject?: Subject; first: boolean; depth: number }
type Print = Shot & { image: string; id: number }
const baseX = 60,
  baseZ = snowLine(baseX)

// These harmless visitors share a clock in every client. None are members of
// the server food chain or fishing fleet. Their cameras have no hit events.
export function visitors(t: number) {
  const dive = t % 216,
    polar = t % 348
  return { divers: dive > 72 ? 0 : dive > 53 ? 1 : 2, icebreaker: polar < 104, polar, dive }
}

function observer(w: World, polar: boolean) {
  const root = w.group(w.scene),
    body = w.group(root),
    paint = skin()
  body.rotation.x = polar ? 0 : -1.32
  w.mesh(body, divingSuit(polar).build(), paint)
  const head = w.mesh(root, maskCamera(polar).build(), paint)
  const legs = [-1, 1].map((i) => {
    const o = w.mesh(body, leg(!polar).build(), paint)
    o.position.set(i * 0.1, -0.73, 0)
    return o
  })
  const flash = w.mesh(head, new T.SphereGeometry(0.045, 6, 5), new T.MeshBasicMaterial({ color: 0xd8f6ff }))
  flash.position.set(-0.147, 0.066, -0.49)
  flash.castShadow = false
  return { root, legs, head, flash }
}

export class Expedition {
  private yacht?: T.Mesh
  private icebreaker?: T.Mesh
  private gun?: T.Mesh
  private guests = new Map<number, ReturnType<typeof observer>>()
  private negatives = new Map<number, string>()
  private pending?: Shot
  private next = 0
  photos: Print[] = []
  constructor(private w: World) {}

  // Save the frame under the reticle at click time, even on slow links. Only
  // the server's confirmation can label the subject or add it to the roll.
  shutter(seq: number) {
    queueMicrotask(() => {
      const image = this.capture()
      if (!image) return
      if (this.negatives.size >= 4) this.negatives.delete(this.negatives.keys().next().value!)
      this.negatives.set(seq, image)
    })
  }

  photo(shot: Shot) {
    const image = this.negatives.get(shot.seq)
    this.negatives.delete(shot.seq)
    if (image) this.develop(shot, image)
    else this.pending = shot
  }

  // Copy only on a shutter release, after Stage presents the frame and before
  // WebGL clears its backbuffer. The film roll is local and bounded.
  private capture() {
    const source = this.w.canvas,
      image = document.createElement('canvas')
    image.width = Math.min(source.width, 1280)
    image.height = Math.round((image.width * source.height) / source.width)
    const ctx = image.getContext('2d')
    if (!ctx) return
    ctx.drawImage(source, 0, 0, image.width, image.height)
    return image.toDataURL('image/jpeg', 0.9)
  }

  private develop(shot: Shot, image = this.capture()) {
    if (!image) return
    this.photos.unshift({ ...shot, id: ++this.next, image })
    if (this.photos.length > 12) this.photos.pop()
  }

  // Camera and tool are head relative. No third-person orbit, even on deck.
  firstPerson(b: Body, yaw: number, pitch: number, t: number) {
    const w = this.w,
      c = w.camera
    const bob = w.props.reducedMotion
      ? 0
      : Math.sin(t * (b.land ? 8 : 2.55)) * Math.min(0.023, 0.006 + Math.hypot(b.vx, b.vz) * 0.009)
    c.position.set(b.x, b.y + bob, b.z)
    c.rotation.set(pitch, yaw, 0, 'YXZ')
    c.fov = b.camera ? 61 : 69
    c.updateProjectionMatrix()
    w.focus = c.position
    w.shadowRadius = 32
    w.look.rush = 0
    if (b.camera && this.gun) this.gun.visible = false
    if (!b.camera) {
      const gun = (this.gun ??= w.mesh(w.scene, harpoon(), skin({ metal: 0.25 })))
      gun.visible = true
      gun.castShadow = false
      const reload = Math.max(0, b.cool / species.human.cool)
      gun.position
        .set(0.23, -0.153 + bob * 0.33, -0.11 + reload * 0.06)
        .applyQuaternion(c.quaternion)
        .add(c.position)
      gun.quaternion.copy(c.quaternion)
      gun.rotateY(0.13)
      gun.rotateX(0.07 + reload ** 18 * 0.16 - 0.26 * Math.sin(reload * Math.PI))
    }
  }

  update(v: Full, t: number, climate: Climate) {
    const w = this.w,
      c = w.camera,
      eye = c.position,
      investigator = !!v.me?.dive
    if (this.gun && !investigator) this.gun.visible = false
    if (investigator && climate.below) {
      const fog = w.scene.fog as T.Fog
      fog.near = 0.35
      fog.far = sight(eye.y)
      fog.color.multiplyScalar(0.26)
      climate.surface.u.far.value = fog.far
      climate.surface.u.haze.value.copy(fog.color)
      const sky = w.skybox.uniforms
      sky.horizon.value.copy(fog.color)
      sky.ground.value.copy(fog.color).multiplyScalar(0.45)
      sky.top.value.multiplyScalar(0.49)
      w.look.exposure = 0.84
      w.look.shafts *= 0.54
    }
    if (this.pending) {
      const shot = this.pending
      this.pending = undefined
      if (investigator) queueMicrotask(() => this.develop(shot))
    }
    const visit = visitors(t),
      reef = Math.hypot(eye.x - yacht.x, eye.z - yacht.z)
    const polar = Math.hypot(eye.x - baseX, eye.z - baseZ)
    if (this.yacht) this.yacht.visible = false
    if (this.icebreaker) this.icebreaker.visible = false
    for (const guest of this.guests.values()) guest.root.visible = false
    if (reef < 250 && v.board.some((q) => q.kind === 'human' && q.up)) {
      const boat = (this.yacht ??= w.mesh(w.scene, researchBoat(), skin()))
      boat.visible = true
      boat.position.set(yacht.x, 0, yacht.z)
    }
    if (reef < 95) for (let i = 0; i < visit.divers; i++) this.observe(i, t, v, false)
    if (polar < 410 && visit.icebreaker) {
      const ship = (this.icebreaker ??= w.mesh(w.scene, researchBoat(true), skin()))
      ship.visible = true
      ship.scale.set(2.5, 2.1, 2.9)
      const leave = Math.max(0, visit.polar - 70)
      ship.position.set(baseX + 18, Math.sin(t * 0.45) * 0.13, baseZ + 39 + 0.36 * leave * leave)
      ship.rotation.set(0, Math.min(Math.PI, 1.85 + leave * 0.09), 0.018 * Math.sin(t * 0.52))
      if (polar < 115 && !leave) for (let i = 0; i < 2; i++) this.observe(i + 2, t, v, true)
    }
  }
  private observe(i: number, t: number, v: Full, polar: boolean) {
    let g = this.guests.get(i)
    if (!g) this.guests.set(i, (g = observer(this.w, polar)))
    g.root.visible = true
    const p = g.root.position,
      phase = t * 0.23 + i * 2.7
    if (polar) {
      const x = baseX + (i === 2 ? -8 : 9)
      const z = snowLine(x) - 4
      p.set(x, floor(x, z) + 1.65, z)
    } else {
      const x = yacht.x + Math.cos(phase) * 5,
        z = yacht.z - 13 + Math.sin(phase) * 4
      p.set(x, Math.max(floor(x, z) + 1.45, -3.4 + Math.cos(t * 0.54 + i)), z)
      for (const [n, o] of g.legs.entries()) o.rotation.x = 0.24 * Math.sin(phase * 13 + n * Math.PI)
    }
    let distance = polar ? 33 : 9
    let heading = polar ? 0 : -phase,
      tilt = polar ? -0.14 : -0.19
    for (const q of v.a) {
      const k = kinds[q.k]
      if (k === 'human' || (polar && k !== 'penguin') || q.f & 1) continue
      const dx = q.x - p.x,
        dy = q.y - p.y,
        dz = q.z - p.z,
        d = Math.hypot(dx, dy, dz)
      if (d > distance || d < 1.4) continue
      distance = d
      heading = Math.atan2(-dx, -dz)
      tilt = Math.asin(dy / d)
    }
    const turn = heading - g.root.rotation.y
    g.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.085
    g.head.rotation.x += (Math.max(-0.66, Math.min(0.52, tilt)) - g.head.rotation.x) * 0.07
    g.flash.visible = (t + i * 2.39) % 7.7 < 0.12
  }
}
