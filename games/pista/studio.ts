// The workshop: a toy-sized workbench under a warm lamp. The car stands on a turntable that doubles as a dyno.
import * as T from 'three'
import type { World } from '../common/stage'
import { Actor } from './actor'
import { clamp, gearboxes, mix, torqueAt, type Car } from './car'
import { Bag, ball, bar, drum, Kit, pose, ring, slab, turn, type Finishes } from './mesh'
import { gravity } from './physics'
import type { Launch } from './trial'

const { PI, sin, cos } = Math
const paper = (
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
  repeat?: [number, number],
) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}
const wood = (g: CanvasRenderingContext2D, w: number, h: number, planks: number, tones: string[]) => {
  let seed = 41
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const high = h / planks
  for (let p = 0; p < planks; p++) {
    g.save()
    g.beginPath()
    g.rect(0, p * high, w, high)
    g.clip()
    g.fillStyle = tones[p % tones.length]
    g.fillRect(0, p * high, w, high)
    for (let i = 0; i < 46; i++) {
      const y = p * high + r() * high,
        bend = (r() - 0.5) * 26
      g.strokeStyle = r() > 0.5 ? '#4a2a141f' : '#ffe2b01c'
      g.lineWidth = 1 + r() * 4
      g.beginPath()
      g.moveTo(0, y)
      g.bezierCurveTo(w * 0.3, y + bend, w * 0.7, y - bend, w, y)
      g.stroke()
    }
    for (let i = 0; i < 2; i++) {
      const x = r() * w,
        y = p * high + high * (0.3 + r() * 0.4)
      for (let k = 5; k; k--) {
        g.strokeStyle = '#4a2a1433'
        g.lineWidth = 2
        g.beginPath()
        g.ellipse(x, y, k * 8, k * 4, 0, 0, 7)
        g.stroke()
      }
    }
    g.fillStyle = '#2d180b8c'
    g.fillRect(0, p * high, w, 4)
    g.restore()
  }
}
// Where the camera looks for each kind of part: angle, height angle, distance and target.
const angles: Record<string, [number, number, number, number, number]> = {
  body: [0.72, 0.2, 9, 0.62, 0],
  engine: [0.4, 0.5, 7, 0.8, -0.4],
  gearbox: [2.55, 0.16, 7, 0.55, 0.8],
  tyre: [1.12, 0.1, 5.8, 0.45, -0.9],
  spring: [0.5, 0.07, 6, 0.45, -0.9],
  aero: [2.42, 0.28, 7.6, 0.8, 0.5],
  brake: [1.3, 0.08, 5, 0.42, -0.9],
  paint: [0.82, 0.28, 8.6, 0.6, 0],
  look: [0.95, 0.24, 7.8, 0.95, 0],
  tune: [1.57, 0.14, 9.4, 0.6, 0],
  home: [0.7, 0.2, 9.8, 0.66, 0],
}
export class Studio {
  group = new T.Group()
  actor: Actor
  private yaw = -0.3
  private pitch = 0.24
  private zoom = 9
  private want = [...angles.home]
  private spin = -1
  private goal = -1
  private hold = 0
  private table = new T.Group()
  private rollers = new T.Group()
  private needle = new T.Group()
  private maps: T.Texture[] = []
  private friends = new Map<string, Actor>()
  private pop = 0
  private fan = new T.Group()
  dyno = 0 // seconds into a pull, 0 when idle
  rpm = 0
  kph = 0 // shown during a launch test
  private run?: Launch
  private noise = 0
  private gear = 0
  constructor(
    readonly w: World,
    readonly finishes: Finishes,
    car: Car,
  ) {
    w.scene.add(this.group)
    this.set()
    this.actor = new Actor(w, finishes, 'studio', car, this.table)
    this.actor.root.position.y = 0.36
    this.actor.root.rotation.y = PI
  }
  private flat(map: T.Texture, w: number, h: number, rough = 0.8, tint = 0xffffff) {
    this.maps.push(map)
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({ map, roughness: rough, color: tint }),
    )
    m.receiveShadow = true
    this.group.add(m)
    return m
  }
  private set() {
    const bench = this.flat(
      paper(
        2048,
        1024,
        (g) => wood(g, 2048, 1024, 7, ['#a98260', '#b58e6b', '#9d7756', '#b08a66']),
        [1.7, 1.4],
      ),
      110,
      48,
      0.6,
    )
    bench.rotation.x = -PI / 2
    bench.position.set(0, 0, 6)
    const wall = this.flat(
      paper(
        128,
        128,
        (g) => {
          g.fillStyle = '#d9d3c3'
          g.fillRect(0, 0, 128, 128)
          g.fillStyle = '#a39a86'
          g.beginPath()
          g.arc(64, 64, 11, 0, 7)
          g.fill()
          g.fillStyle = '#fff3d655'
          g.beginPath()
          g.arc(64, 70, 12, 0, 7)
          g.fill()
          g.fillStyle = '#4f4a40'
          g.beginPath()
          g.arc(64, 64, 9, 0, 7)
          g.fill()
        },
        [74, 20],
      ),
      110,
      30,
      0.9,
    )
    wall.position.set(0, 13, -17.6)
    // Blueprint and cutting mat below the turntable
    const print = this.flat(
      paper(1024, 640, (g) => {
        g.fillStyle = '#215f8f'
        g.fillRect(0, 0, 1024, 640)
        g.strokeStyle = '#ffffff2e'
        g.lineWidth = 1.5
        for (let i = 0; i < 1024; i += 32) g.strokeRect(i, -2, 32, 644)
        for (let i = 0; i < 640; i += 32) g.strokeRect(-2, i, 1028, 32)
        g.strokeStyle = '#ffffffcc'
        g.lineWidth = 4
        g.strokeRect(26, 26, 972, 588)
        for (const x of [120, 700]) {
          g.beginPath()
          g.moveTo(x, 420)
          g.bezierCurveTo(x + 10, 340, x + 50, 350, x + 80, 330)
          g.bezierCurveTo(x + 110, 270, x + 170, 270, x + 200, 330)
          g.bezierCurveTo(x + 240, 340, x + 250, 360, x + 250, 420)
          g.closePath()
          g.stroke()
          for (const k of [55, 195]) {
            g.beginPath()
            g.arc(x + k, 420, 34, 0, 7)
            g.stroke()
          }
        }
        g.fillStyle = '#ffffffd9'
        g.font = "700 34px 'Space Grotesk Variable',sans-serif"
        g.fillText('Track Workshop', 60, 90)
        g.font = "500 22px 'Space Grotesk Variable',sans-serif"
        g.fillText('Scale 1:28', 60, 122)
      }),
      17,
      10.6,
      0.92,
    )
    print.rotation.set(-PI / 2, 0, 0.16)
    print.position.set(0.6, 0.02, 0.6)
    const k = new Kit(this.finishes)
    k.matte.put(slab(110, 1.6, 0.7, 0.2, 2), 0x8a6546, pose(0, -0.55, 30))
    k.matte.put(slab(110, 0.7, 0.5, 0.1), 0x9a7452, pose(0, 0.3, -17.3))
    // Turntable base
    k.metal.put(
      turn(
        [
          [3.75, 0],
          [3.7, 0.12],
          [3.5, 0.17],
        ],
        64,
      ),
      0x8d97a5,
    )
    k.toy.put(
      turn(
        [
          [4.05, 0],
          [4, 0.09],
          [3.8, 0.12],
        ],
        64,
      ),
      0xf0452c,
    )
    // Shelf for the cars of friends
    k.matte.put(slab(20, 0.42, 5.4, 0.1), 0xa67e5b, pose(0, 3.15, -14.6))
    for (const x of [-8.6, 0, 8.6]) {
      k.metal.bar(0x6d7683, [x, 3, -16.9], [x, 3, -12.4], 0.1)
      k.metal.bar(0x6d7683, [x, 1.1, -17], [x, 3, -13.4], 0.08)
    }
    // Paint pots with drips
    const pot = (x: number, z: number, s: number, c: number) => {
      const at = (y: number, o = {}) => pose(x, y * s, z, { s, ...o })
      k.metal.put(
        turn(
          [
            [0.98, 0],
            [1, 0.1],
            [1, 1.9],
            [1.06, 1.94],
            [1.06, 2.02],
            [0.92, 2.02],
            [0.92, 1.8],
          ],
          28,
        ),
        0xc3cad3,
        at(0),
      )
      k.toy.put(
        turn(
          [
            [1.005, 0.3],
            [1.012, 0.36],
            [1.012, 1.5],
            [1.005, 1.56],
          ],
          28,
        ),
        0xfdf6e6,
        at(0),
      )
      k.toy.put(drum(0.93, 0.93, 0.1, 26, 0), c, at(1.84))
      for (const [a, h] of [
        [0.4, 0.8],
        [0.62, 0.5],
        [2.2, 0.65],
        [2.9, 0.4],
      ])
        k.toy.put(
          slab(0.26, h, 0.1, 0.05),
          c,
          pose(x + sin(a) * 1.03 * s, (1.98 - h / 2) * s, z + cos(a) * 1.03 * s, { s, ry: a }),
        )
    }
    pot(-12.6, -8.4, 1.25, 0xf0452c)
    pot(-15.6, -6.6, 1.1, 0x2b74e8)
    pot(-10.2, -11, 1, 0xffc52e)
    pot(14.8, -9.6, 1.3, 0x18a878)
    // Mug of pencils and a brush
    k.toy.put(
      turn(
        [
          [1.5, 0],
          [1.6, 0.2],
          [1.6, 3.6],
          [1.44, 3.6],
          [1.4, 0.3],
          [0, 0.3],
        ],
        32,
      ),
      0x25a7a0,
      pose(11.4, 0, -7.6),
    )
    k.toy.put(ring(1, 0.2, 22, 10), 0x25a7a0, pose(13.1, 1.9, -7.6, { rx: PI / 2 }))
    const pencil = (a: number[], d: number[], c: number) => {
      const len = Math.hypot(...d),
        e = d.map((v, i) => a[i] + (v / len) * 7),
        f = d.map((v, i) => a[i] + (v / len) * 7.7),
        g = d.map((v, i) => a[i] + (v / len) * 7.95)
      k.toy.bar(c, a, e, 0.24, 6)
      const [s, m] = bar(e, f, 0.18, 6)
      k.toy.put(s, 0xf3d3a0, m)
      k.toy.bar(0x23262e, f, g, 0.08, 6)
    }
    pencil([11, 0.6, -7.8], [-0.24, 1, -0.05], 0xffc52e)
    pencil([11.8, 0.6, -7.9], [0.16, 1, -0.2], 0xf0452c)
    pencil([11.4, 0.6, -7.2], [0.05, 1, 0.12], 0x2b74e8)
    pencil([6.9, 0.26, 4.9], [1, 0, -0.42], 0xffc52e)
    // Tools on the wall
    const spanner = (x: number, y: number, long: number, turnBy: number) => {
      const m = pose(x, y, -17.1, { rz: turnBy })
      k.metal.put(slab(0.6, long, 0.26, 0.1, 2), 0xb9c2cd, m)
      for (const e of [-1, 1])
        k.metal.put(
          ring(0.62, 0.26, 24, 8, PI * 1.55),
          0xb9c2cd,
          m
            .clone()
            .multiply(pose(0, e * (long / 2 + 0.45), 0, { rx: PI / 2, ry: 0, rz: 0 }))
            .multiply(new T.Matrix4().makeRotationY(e > 0 ? -0.9 - PI / 2 : PI / 2 - 0.7)),
        )
    }
    spanner(-13.4, 11, 4.4, 0.05)
    spanner(-11.4, 11.4, 3.4, -0.04)
    spanner(-9.8, 11.7, 2.6, 0.03)
    const driver = (x: number, c: number, long: number) => {
      k.toy.put(
        turn(
          [
            [0, 0],
            [0.42, 0.1],
            [0.5, 0.5],
            [0.44, 1.6],
            [0.52, 2],
            [0.3, 2.3],
            [0, 2.34],
          ],
          14,
        ),
        c,
        pose(x, 13, -17),
      )
      k.metal.bar(0xc3cad3, [x, 13, -17], [x, 13 - long, -17], 0.13)
    }
    driver(-5.6, 0xf0452c, 3.4)
    driver(-4, 0xffc52e, 2.6)
    driver(-2.4, 0x25a7a0, 3)
    // Hammer and saw
    k.toy.put(slab(0.6, 6, 0.44, 0.18, 2), 0xb9773d, pose(8, 10.6, -17.1, { rz: 0.08 }))
    k.metal.put(slab(2.7, 1.05, 0.95, 0.16, 2), 0x7b8593, pose(7.74, 13.7, -17, { rz: 0.08 }))
    k.metal.put(slab(5.4, 1.9, 0.12, 0.03), 0xc9d0d9, pose(13, 12.4, -17.1, { rz: -0.1 }))
    k.toy.put(ring(0.85, 0.32, 22, 8), 0xf0452c, pose(16.4, 12.1, -17, { rx: PI / 2 }))
    // Track pieces waiting in a box
    k.matte.put(slab(5.6, 2.2, 4, 0.1), 0xc79a63, pose(-20, 1.1, -10, { ry: 0.3 }))
    k.toy.put(slab(1.7, 0.3, 4.4, 0.1, 2), 0x4a505d, pose(-20.4, 2.6, -10, { ry: 0.6, rz: 0.4 }))
    k.toy.put(slab(1.7, 0.3, 4, 0.1, 2), 0xf0452c, pose(-19.2, 2.7, -9.6, { ry: -0.3, rz: -0.5 }))
    // Desk lamp
    k.toy.put(
      turn(
        [
          [2, 0],
          [1.9, 0.3],
          [0.5, 0.46],
          [0.3, 0.7],
        ],
        30,
      ),
      0xffc52e,
      pose(19, 0, -9),
    )
    k.metal.bar(0x8d97a5, [19, 0.5, -9], [21.5, 9, -11], 0.2)
    k.metal.bar(0x8d97a5, [21.5, 9, -11], [14.5, 14.5, -7], 0.2)
    k.toy.put(ball(12, 8), 0xffc52e, pose(21.5, 9, -11, { s: 0.9 }))
    const shade = pose(13.6, 13.8, -6.6, { rz: -0.72, rx: 0.36 })
    k.toy.put(
      turn(
        [
          [2.7, -1.6],
          [1.4, 0.7],
          [0.7, 1.4],
          [0, 1.5],
        ],
        30,
      ),
      0xffc52e,
      shade,
    )
    k.toy.put(
      turn(
        [
          [0, 1.3],
          [0.6, 1.2],
          [1.3, 0.6],
          [2.62, -1.6],
        ].reverse() as [number, number][],
        30,
      ),
      0xfff2cf,
      shade,
    )
    k.glow.put(ball(16, 10), 0xffdf9a, shade.clone().multiply(pose(0, -0.5, 0, { s: 1.5 })))
    // A gauge next to the turntable
    k.toy.put(slab(2.6, 2.5, 0.8, 0.24, 2), 0x2b3242, pose(6.4, 1.5, -2.4, { ry: -0.6, rx: -0.12 }))
    k.toy.put(
      drum(1.02, 1.02, 0.1, 30, 0.02),
      0xfdf6e6,
      pose(6.4, 1.6, -2.4, { ry: -0.6, rx: -0.12 }).multiply(pose(0, 0, 0.41, { rx: PI / 2 })),
    )
    k.metal.put(
      ring(1.04, 0.09, 32, 8),
      0xd79a22,
      pose(6.4, 1.6, -2.4, { ry: -0.6, rx: -0.12 }).multiply(pose(0, 0, 0.44, { rx: PI / 2 })),
    )
    for (let i = 0; i <= 8; i++) {
      const a = (1.25 - i / 3.2) * PI
      k.toy.put(
        slab(0.06, 0.2, 0.03, 0.005),
        i > 6 ? 0xf0452c : 0x23262e,
        pose(6.4, 1.6, -2.4, { ry: -0.6, rx: -0.12 }).multiply(
          pose(cos(a) * 0.82, sin(a) * 0.82, 0.47, { rz: a - PI / 2 }),
        ),
      )
    }
    k.build(this.group)
    const hand = new Bag()
      .put(slab(0.07, 0.86, 0.04, 0.01), 0xf0452c, pose(0, 0.34, 0))
      .put(drum(0.12, 0.12, 0.08, 14), 0x23262e, pose(0, 0, 0, { rx: PI / 2 }))
    this.needle.add(new T.Mesh(hand.build(), this.finishes.list.toy))
    const face = new T.Group()
    face.position.set(6.4, 1.6, -2.4)
    face.rotation.set(-0.12, -0.6, 0)
    this.needle.position.z = 0.5
    face.add(this.needle)
    this.group.add(face)
    // Turning plate with rollers
    const plate = new Kit(this.finishes)
    plate.metal.put(
      turn(
        [
          [3.5, 0.17],
          [3.46, 0.34],
          [3.34, 0.36],
          [0, 0.36],
        ],
        64,
      ),
      0x59626f,
    )
    for (let i = 0; i < 36; i++)
      plate.toy.put(
        slab(0.1, 0.02, 0.36, 0.01),
        i % 3 ? 0xfdf6e6 : 0xf0452c,
        pose(sin((i / 36) * PI * 2) * 3.14, 0.365, cos((i / 36) * PI * 2) * 3.14, { ry: (i / 36) * PI * 2 }),
      )
    plate.matte.put(ring(2.7, 0.03, 60, 6), 0x2d333d, pose(0, 0.36, 0))
    plate.build(this.table)
    const drums = new Kit(this.finishes)
    for (const z of [-1, 1])
      for (const e of [-0.24, 0.24])
        drums.metal.put(drum(0.2, 0.2, 2.6, 18), 0xb9c2cd, pose(0, 0, z * 1.35 + e, { rz: PI / 2 }))
    drums.build(this.rollers)
    this.rollers.position.y = 0.12
    this.table.add(this.rollers)
    this.group.add(this.table)
    // Small fan that blows during a dyno pull
    const f = new Kit(this.finishes)
    for (let i = 0; i < 4; i++)
      f.toy.put(
        slab(0.5, 0.95, 0.06, 0.03),
        0x25a7a0,
        pose(cos((i * PI) / 2) * 0.62, sin((i * PI) / 2) * 0.62, 0, { rz: (i * PI) / 2 + 0.4, ry: 0.5 }),
      )
    f.metal.put(ring(1.3, 0.05, 28, 6), 0xc3cad3, pose(0, 0, 0, { rx: PI / 2 }))
    f.build(this.fan)
    this.fan.position.set(-6.6, 1.9, -4.8)
    this.fan.rotation.y = 0.9
    this.group.add(this.fan)
    const foot = new Kit(this.finishes)
    foot.toy.put(
      turn(
        [
          [1, 0],
          [0.94, 0.2],
          [0.2, 0.36],
          [0.16, 1.9],
        ],
        20,
      ),
      0x2b3242,
      pose(-6.6, 0, -4.8),
    )
    foot.build(this.group)
  }
  mood() {
    const { w } = this
    w.sky(0xe9dfd0, 400, 60, { top: 0xf2ece2, horizon: 0xe6dac8, ground: 0x8a6f58, sun: 0xfff0d8, glow: 0.8 })
    w.scene.environmentIntensity = 0.72
    w.relight(0.62, 0.86, 0.48)
    w.light.color.setHex(0xffeed6)
    w.light.intensity = 2.7
    w.hemi.color.setHex(0xe8f0ff)
    w.hemi.groundColor.setHex(0xa88a6c)
    w.hemi.intensity = 0.8
    w.look.exposure = 1
    w.look.rush = 0
  }
  focus(on: string) {
    this.want = [...(angles[on] ?? angles.home)]
    this.face(this.want[0])
    this.hold = on === 'home' ? 1 : 9
  }
  // The turntable shows the car from this side, by the shortest way.
  private face(side: number) {
    const to = this.yaw - side
    this.goal = to + Math.round((this.spin - to) / (PI * 2)) * PI * 2
  }
  drag(dx: number, dy: number) {
    this.goal += dx * 3.4
    this.want[1] = clamp(this.want[1] - dy * 1.6, 0.03, 1.2)
    this.hold = 6
  }
  wheel(d: number) {
    this.want[2] = clamp(this.want[2] + Math.sign(d) * 0.8, 3.6, 13)
    this.hold = 6
  }
  dress(car: Car) {
    const before = this.actor.car
    if (!this.actor.dress(car)) return
    if (
      car.body !== before.body ||
      car.tyre !== before.tyre ||
      car.aero !== before.aero ||
      car.engine !== before.engine ||
      car.spring !== before.spring ||
      car.rim !== before.rim ||
      car.topper !== before.topper ||
      car.gearbox !== before.gearbox ||
      car.brake !== before.brake
    )
      this.pop = 1
  }
  // Cars of the other players stand on the shelf.
  guests(list: { id: string; car: Car }[]) {
    for (const [id, a] of this.friends)
      if (!list.some((s) => s.id === id)) {
        a.dispose()
        this.friends.delete(id)
      }
    list.forEach((s, i) => {
      let a = this.friends.get(s.id)
      if (!a)
        this.friends.set(s.id, (a = new Actor(this.w, this.finishes, 'shelf' + s.id, s.car, this.group)))
      else a.dress(s.car)
      a.root.position.set((i - (list.length - 1) / 2) * 3.4, 3.36, -13.9)
      a.root.rotation.y = PI + 0.35 - i * 0.12
      a.root.scale.setScalar(0.94)
    })
  }
  head(id: string) {
    return this.friends.get(id)?.root.position
  }
  pull(run?: Launch) {
    if (this.dyno) return
    this.run = run
    this.w.audio.play('power')
    this.dyno = 0.001
    this.gear = 0
    this.want = [...angles.tune]
    this.face(1.15)
  }
  update(dt: number, t: number, ui: { left: number; right: number }) {
    const { w, actor, want } = this,
      { spec, model: m } = actor,
      cam = w.camera
    // Dyno: three gears through the whole rev range
    let load = 0
    if (this.dyno) {
      this.dyno += dt
      const test = this.run,
        run = test ? 5 : 4.6,
        x = Math.min(1, this.dyno / run),
        gears = gearboxes[actor.car.gearbox].cvt ? 1 : 3,
        g = Math.min(gears - 1, Math.floor(x * gears)),
        f = clamp(x * gears - g, 0, 1),
        at = Math.min(299, Math.floor(this.dyno * 60)),
        now = test ? test.gear[at] : g
      if (now !== this.gear) {
        this.gear = now
        w.audio.play('relay')
        for (const e of m.exhaust) {
          const p = e.clone().applyMatrix4(m.root.matrixWorld)
          w.fx.emit(p.x, p.y, p.z, {
            sprite: 'flame',
            n: 3,
            color: [0xffc24a, 0x6fb8ff],
            to: 0xff5a1f,
            size: 0.4,
            grow: 0.3,
            life: 0.16,
            speed: 3,
            dir: [0, 0.3, 1],
            spread: 0.2,
            add: 1,
            hdr: 4,
          })
        }
      }
      this.rpm = test ? test.rpm[at] : mix(spec.redline * (g ? 0.62 : 0.25), spec.redline * 0.98, f ** 0.8)
      this.kph = test ? test.speed[at] * 3.6 : 0
      load = torqueAt(spec, this.rpm) / spec.torque
      this.noise += dt * 30
      if (this.noise > 1 && !spec.electric) {
        this.noise = 0
        const e = m.exhaust[0]
        if (e) {
          const p = e.clone().applyMatrix4(m.root.matrixWorld)
          w.fx.emit(p.x, p.y, p.z, {
            sprite: 'smoke',
            n: 1,
            color: 0xe6e0d6,
            size: 0.3,
            grow: 4,
            life: 0.8,
            speed: 2,
            spread: 0.3,
            dir: [0, 0.4, 0],
            gravity: -0.8,
            drag: 1.4,
            alpha: 0.3,
          })
        }
      }
      if (this.dyno > run) {
        this.dyno = 0
        w.audio.play('star')
      }
    } else this.rpm += (spec.idle - this.rpm) * Math.min(1, dt * 2.6)
    const power = load * (this.rpm / spec.redline)
    actor.look.rpm = this.rpm
    actor.look.gas = load > 0
    actor.look.spin = this.dyno
      ? this.run
        ? this.kph / 3.6 / m.radius
        : (this.rpm / spec.redline) * 60 * (0.4 + this.gear * 0.3)
      : actor.look.spin * Math.exp(-dt * 2)
    this.fan.rotation.z += dt * (this.dyno ? 34 : 1.5)
    this.needle.rotation.z = mix(
      0.75 * PI,
      -0.75 * PI,
      clamp(this.rpm / Math.max(1, spec.redline) + sin(t * 40) * 0.008 * load, 0, 1),
    )
    // Turntable and spring on arrival of a new part
    this.hold = Math.max(0, this.hold - dt)
    if (!this.dyno && !this.hold && !w.props.reducedMotion) this.goal += dt * 0.14
    this.spin += (this.goal - this.spin) * (1 - Math.exp(-dt * 5))
    this.table.rotation.y = this.spin
    this.pop = Math.max(0, this.pop - dt * 2.4)
    const jump = this.pop ? Math.abs(sin((1 - this.pop) * PI * 2)) * this.pop * 0.26 : 0
    this.rollers.position.y = mix(this.rollers.position.y, this.dyno ? 0.32 : 0.05, Math.min(1, dt * 8))
    this.rollers.children.forEach((o) => (o.visible = this.dyno > 0))
    m.root.position.y = jump
    m.root.scale.set(1 + jump * 0.12, 1 - jump * 0.18, 1 + jump * 0.12)
    m.body.rotation.x = -power * 0.02 + sin(t * 47) * 0.002 * load
    m.body.rotation.z = spec.electric ? 0 : sin(t * 55) * (0.0012 + 0.004 * load)
    const sum = spec.front + spec.rear
    m.wheels.forEach((q) => {
      const sag = (spec.mass * gravity * (q.axle ? spec.front : spec.rear)) / sum / 2 / spec.k[q.axle]
      q.hub.position.y = m.radius - Math.min(sag, 0.2) * this.pop * 0.4
      q.hub.rotation.y = q.axle ? 0 : sin(t * 0.5) * 0.24 * (this.dyno ? 0 : 1)
      const driven = q.axle ? spec.split > 0.05 : spec.split < 0.95
      if (driven) q.spin.rotation.x -= actor.look.spin * dt
    })
    m.key.rotation.z += dt * (this.dyno ? 9 : 0.7)
    if (m.fan) m.fan.rotation.z += dt * 24
    if (m.prop) m.prop.rotation.y += dt * (this.dyno ? 22 : 3)
    m.lights(false, 0)
    for (const f of this.friends.values()) {
      f.model.key.rotation.z += dt * 0.5
      f.model.lights(false, 0)
    }
    const s = spec.electric ? 'electric' : 'engine'
    w.audio.loop('dyno' + s, s, {
      gain: this.dyno ? 0.11 + load * 0.16 : 0,
      freq: spec.electric ? 60 + this.rpm * 0.03 : 26 + (this.rpm / 60) * spec.cyl * 0.36,
      tone: 0.8 + load,
    })
    w.audio.loop('blower', 'wind', { gain: this.dyno ? 0.12 : 0, tone: 1.6 })
    // Camera, shifted so the car sits between the panels
    const e = 1 - Math.exp(-dt * 4.5)
    this.pitch += (want[1] - this.pitch) * e
    this.zoom += (want[2] - this.zoom) * e
    this.tx += (want[4] - this.tx) * e
    this.ty += (want[3] - this.ty) * e
    const wide = w.canvas.clientWidth,
      high = w.canvas.clientHeight,
      free = Math.max(0.35, (wide - ui.left - ui.right) / wide),
      slim = Math.max(1, (1.02 * high) / Math.max(1, wide * free))
    const d = this.zoom * slim
    cam.fov = 38
    cam.up.set(0, 1, 0)
    const tz = -this.tx * cos(this.spin),
      tx = -this.tx * sin(this.spin)
    cam.position.set(
      tx + sin(this.yaw) * cos(this.pitch) * d,
      0.36 + this.ty + sin(this.pitch) * d,
      tz + cos(this.yaw) * cos(this.pitch) * d,
    )
    cam.lookAt(tx, 0.36 + this.ty, tz)
    cam.setViewOffset(wide, high, ((ui.right - ui.left) / 2) * 1, 0, wide, high)
  }
  private tx = 0
  private ty = 0.6
  dispose() {
    this.maps.forEach((m) => m.dispose())
    this.actor.dispose()
    for (const a of this.friends.values()) a.dispose()
  }
}
