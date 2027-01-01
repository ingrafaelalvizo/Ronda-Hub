import * as T from 'three'
import type { World } from '../common/stage'
import { foodInfo, isKind, kinds, species, type Kind, type Food } from './data'
import { sight } from './dive'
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

// Researchers on the ice shelf beside their ship. Divers and boats at sea are real
// bodies in the simulation, see `people.ts`.
function observer(w: World) {
  const root = w.group(w.scene),
    body = w.group(root),
    paint = skin()
  w.mesh(body, divingSuit(true).build(), paint)
  const head = w.mesh(root, maskCamera(true).build(), paint)
  for (const i of [-1, 1]) w.mesh(body, leg(false).build(), paint).position.set(i * 0.1, -0.73, 0)
  const flash = w.mesh(head, new T.SphereGeometry(0.045, 6, 5), new T.MeshBasicMaterial({ color: 0xd8f6ff }))
  flash.position.set(-0.147, 0.066, -0.49)
  flash.castShadow = false
  return { root, head, flash }
}

export class Expedition {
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
  firstPerson(b: Body, yaw: number, pitch: number, t: number, lift = 0) {
    const w = this.w,
      c = w.camera
    const bob = w.props.reducedMotion
      ? 0
      : (b.helm ? 0 : 1) * Math.sin(t * (b.land ? 8 : 2.55)) * Math.min(0.023, 0.006 + Math.hypot(b.vx, b.vz) * 0.009)
    c.position.set(b.x, b.y + bob + lift, b.z)
    c.rotation.set(pitch, yaw, 0, 'YXZ')
    c.fov = b.camera ? 61 : 69
    c.updateProjectionMatrix()
    w.focus = c.position
    w.shadowRadius = 32
    w.look.rush = 0
    if ((b.camera || b.helm) && this.gun) this.gun.visible = false
    if (!b.camera && !b.helm) {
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
    const polar = Math.hypot(eye.x - baseX, eye.z - baseZ)
    if (this.icebreaker) this.icebreaker.visible = polar < 410
    for (const guest of this.guests.values()) guest.root.visible = false
    if (polar < 410) {
      const ship = (this.icebreaker ??= w.mesh(w.scene, researchBoat(true), skin()))
      ship.scale.set(2.5, 2.1, 2.9)
      ship.position.set(baseX + 18, Math.sin(t * 0.45) * 0.13, baseZ + 39)
      ship.rotation.set(0, 1.85, 0.018 * Math.sin(t * 0.52))
      if (polar < 115) for (let i = 0; i < 2; i++) this.observe(i, t, v)
    }
  }
  private observe(i: number, t: number, v: Full) {
    let g = this.guests.get(i)
    if (!g) this.guests.set(i, (g = observer(this.w)))
    g.root.visible = true
    const p = g.root.position,
      x = baseX + (i ? 9 : -8),
      z = snowLine(x) - 4
    p.set(x, floor(x, z) + 1.65, z)
    let distance = 33,
      heading = 0,
      tilt = -0.14
    for (const q of v.a) {
      const k = kinds[q.k]
      if (k === 'human' || q.f & 1) continue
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
