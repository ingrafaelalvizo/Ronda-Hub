// Dead animals: the body first, then ribs showing through, then a skeleton that sinks.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import type { Beast, Zoo } from './beasts'
import { kinds, lengthOf, species, type Kind } from './data'
import { blend, fin, Forge, skin, tube, type Vec } from './forge'

// Id, species, coat, growth, place, heading, upside down, share of flesh left, bones.
export type Corpse = [number, number, number, number, number, number, number, number, number, number, number]
const soft: Kind[] = ['jellyfish', 'octopus', 'crab']
const warm: Kind[] = [
  'whale',
  'orca',
  'dolphin',
  'seal',
  'monkSeal',
  'bear',
  'crocodile',
  'turtle',
  'penguin',
  'gull',
  'pelican',
]
function skeleton(thick: boolean, g: number) {
  const f = new Forge(),
    bone = 0xe9e1c8,
    old = 0xb7ac8d,
    ribs = thick ? 9 : 15
  f.shape(
    tube(
      [
        [0, 0.02, -0.34],
        [0, 0.035, -0.1],
        [0, 0.02, 0.2],
        [0, 0, 0.46],
      ],
      thick ? 0.017 : 0.011,
      0.005,
      bone,
      7,
      24,
    ),
  )
  for (let i = 0; i < 20; i++)
    f.add(
      'stone',
      i % 2 ? bone : old,
      [0, 0.026 - i * 0.0011, -0.32 + i * 0.039],
      [0.046 - i * 0.0017, 0.05 - i * 0.0018, 0.024],
    )
  // Skull: brow, jaws and empty sockets.
  f.add('ball', bone, [0, 0.03, -0.37], [g * 1.1, g * 0.9, 0.13])
    .shape(
      tube(
        [
          [0, 0.02, -0.4],
          [0, 0.01, -0.5],
        ],
        g * 0.36,
        g * 0.13,
        bone,
        8,
        4,
      ),
    )
    .shape(
      tube(
        [
          [0, 0.012, -0.335],
          [0, -0.012 - g * 0.16, -0.4],
          [0, -0.014 - g * 0.1, -0.495],
        ],
        g * 0.26,
        g * 0.1,
        old,
        7,
        4,
      ),
    )
  for (const s of [-1, 1]) {
    f.add('ball', 0x1a1612, [s * g * 0.44, 0.045, -0.385], [g * 0.24, g * 0.3, g * 0.34])
    for (let i = 0; i < 5; i++)
      f.add('cone', 0xfff8e6, [s * g * 0.14, 0.001, -0.485 + i * 0.02], [0.007, 0.02, 0.007], [Math.PI, 0, 0])
    for (let i = 0; i < ribs; i++) {
      const u = i / (ribs - 1),
        z = -0.25 + u * (thick ? 0.36 : 0.52),
        w = g * (0.55 + 0.5 * Math.sin(Math.PI * (0.16 + u * 0.72))) * (1 - u * 0.3)
      f.shape(
        tube(
          [
            [0, 0.03, z],
            [s * w * 0.85, 0.02 + w * 0.2, z + 0.012],
            [s * w, -w * 0.5, z + 0.03],
            [s * w * 0.42, -w * 1.1, z + 0.05],
          ],
          thick ? 0.0085 : 0.0045,
          0.0028,
          i % 2 ? bone : old,
          5,
          7,
        ),
      )
    }
  }
  if (!thick)
    for (let i = 0; i < 16; i++)
      f.add(
        'cone',
        bone,
        [0, 0.075 - i * 0.002, -0.22 + i * 0.036],
        [0.007, 0.09 - i * 0.003, 0.007],
        [0.4, 0, 0],
      )
  const fork = thick ? Math.PI / 2 : 0
  f.shape(
    fin(
      [
        [-0.11, 0.05, 0.075, 0.002],
        [0, -0.012, 0.03, 0.01],
        [0.11, 0.05, 0.075, 0.002],
      ],
      old,
      8,
    ),
    [0, 0, 0.45],
    [1, 1, 1],
    [0, 0, fork],
  )
  return f.build()
}
// Torn flesh that still hangs on the ribs.
function scraps() {
  const f = new Forge()
  for (let i = 0; i < 16; i++) {
    const u = i / 15,
      side = i % 2 ? 1 : -1,
      w = 0.03 + Math.sin(Math.PI * u) * 0.03
    f.add(
      'chip',
      blend(0x8f1f2b, 0xdf6c66, ((i * 7) % 5) / 4),
      [side * w * (0.5 + (i % 3) * 0.3), 0.018 - ((i * 5) % 4) * 0.016, -0.27 + u * 0.5],
      [0.045 + (i % 3) * 0.012, 0.03, 0.085],
      [i * 0.4, i * 1.3, side * 0.5],
    )
  }
  return f.build()
}
type Body = {
  kind: Kind
  beast: Beast
  bones: Root
  flesh: T.Mesh
  tilt: Root
  roll: number
  last: Corpse
  gone: boolean
  fade: number
}
export class Remains {
  private all = new Map<number, Body>()
  private stock = new Map<string, T.BufferGeometry>()
  private ivory = skin({ rough: 0.75 })
  private raw = skin({ rough: 0.35 })
  constructor(
    readonly w: World,
    readonly zoo: Zoo,
  ) {
    w.controller.signal.addEventListener('abort', () => this.stock.forEach((g) => g.dispose()))
  }
  private shape(key: string, make: () => T.BufferGeometry) {
    let g = this.stock.get(key)
    if (!g) this.stock.set(key, (g = make()))
    return g
  }
  update(list: Corpse[], t: number, dt: number, far: number) {
    const seen = new Set<number>(),
      eye = this.w.camera.position
    for (const c of list) {
      const kind = kinds[c[1]]
      if (!kind) continue
      seen.add(c[0])
      let b = this.all.get(c[0])
      if (!b) {
        const bones = this.w.group(this.w.scene),
          tilt = this.w.group(bones),
          thick = warm.includes(kind)
        tilt.rotation.order = 'YXZ'
        const girth = Math.max(0.05, species[kind].girth * 0.62)
        const frame = new T.Mesh(
            this.shape(thick + girth.toFixed(2), () => skeleton(thick, girth)),
            this.ivory,
          ),
          flesh = new T.Mesh(this.shape('scraps', scraps), this.raw)
        frame.castShadow = true
        frame.visible = !soft.includes(kind)
        tilt.add(frame, flesh)
        b = { kind, beast: this.zoo.take(kind), bones, flesh, tilt, roll: 0, last: c, gone: false, fade: 1 }
        b.beast.root.position.set(c[4], c[5], c[6])
        bones.position.copy(b.beast.root.position)
        this.all.set(c[0], b)
      }
      b.last = c
      b.gone = false
    }
    for (const [id, b] of this.all) {
      const [, , coat, g, x, y, z, yaw, belly, left, bare] = b.last
      // Skeletons fade by shrinking once the server forgets them.
      if (!seen.has(id)) {
        b.fade -= dt * 1.6
        if (b.fade <= 0) {
          this.zoo.give(b.kind, b.beast)
          b.bones.removeFromParent()
          this.all.delete(id)
          continue
        }
      }
      const at = b.beast.root.position,
        k = 1 - Math.exp(-dt * 6),
        l = lengthOf(b.kind, g),
        // Flesh is stripped in three stages: whole, open ribs, bare bones.
        whole = !bare && left > 0.45,
        swell = bare ? 0 : 1
      at.x += (x - at.x) * k
      at.y += (y - at.y) * k
      at.z += (z - at.z) * k
      const near = at.distanceTo(eye) < far + l
      // Rolls over slowly while it drifts.
      b.roll += ((belly ? Math.PI : 0.55) - b.roll) * (1 - Math.exp(-dt * 0.7))
      const rock = Math.sin(t * 0.6 + id) * 0.07 * swell,
        pitch = bare ? 0.1 : Math.sin(t * 0.4 + id * 2) * 0.06
      b.beast.root.visible = near && whole
      b.bones.visible = near && left < 0.8
      if (b.beast.root.visible) {
        b.beast.paint(coat)
        const thin = 0.84 + 0.16 * left
        b.beast.root.scale.setScalar(l)
        b.beast.tilt.scale.set(thin, thin, 1)
        b.beast.tilt.rotation.set(pitch, yaw, b.roll + rock)
        b.beast.act({
          t: id,
          dt: 0.016,
          speed: 0,
          run: false,
          turn: 0,
          land: false,
          air: false,
          rest: true,
          tuck: false,
          bite: 0.35,
          dash: false,
          flash: 0,
          ghost: 0,
          climb: 0,
        })
      }
      if (b.bones.visible) {
        b.bones.position.copy(at)
        b.bones.scale.setScalar(l * 0.97 * Math.max(0.01, b.fade))
        b.tilt.rotation.set(pitch + (bare ? 0.14 : 0), yaw, b.roll + rock)
        b.flesh.visible = !bare && left < 0.8
        b.flesh.scale.setScalar(0.55 + left * 0.9)
      }
    }
  }
}
