// Glowing shots in one instanced mesh, shared by dogfights and firefights.
import * as T from 'three'

type Shot = {
  p: T.Vector3
  d: T.Vector3
  speed: number
  left: number
  long: number
  wide: number
  color: T.Color
  by: string
  age: number
}
const m4 = new T.Matrix4(),
  q = new T.Quaternion(),
  s = new T.Vector3(),
  v = new T.Vector3(),
  ahead = new T.Vector3(0, 0, -1)
export class Bolts {
  list: Shot[] = []
  private mesh: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial>
  constructor(
    scene: T.Object3D,
    private o: {
      most?: number
      hit?: (p: T.Vector3, d: T.Vector3, by: string, step: number) => boolean // true stops the shot
      end?: (p: T.Vector3, d: T.Vector3, color: T.Color) => void // ran out of reach: a wall
    } = {},
  ) {
    const g = new T.CapsuleGeometry(0.5, 1, 2, 7)
    g.rotateX(Math.PI / 2)
    g.scale(1, 1, 0.5)
    this.mesh = new T.InstancedMesh(
      g,
      new T.MeshBasicMaterial({
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
      o.most ?? 320,
    )
    this.mesh.setColorAt(0, new T.Color())
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 40
    this.mesh.count = 0
    scene.add(this.mesh)
  }
  add(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    speed: number,
    left: number,
    color: number,
    by: string,
    wide = 0.05,
    long = 1.6,
  ) {
    if (this.list.length >= (this.o.most ?? 320)) this.list.shift()
    this.list.push({
      p: new T.Vector3(x, y, z),
      d: new T.Vector3(dx, dy, dz).normalize(),
      speed,
      left,
      long,
      wide,
      color: new T.Color(color).lerp(new T.Color(0xffffff), 0.12).multiplyScalar(5),
      by,
      age: 0,
    })
  }
  update(dt: number) {
    const keep: Shot[] = []
    for (const b of this.list) {
      const go = Math.min(b.left, b.speed * dt)
      b.age += dt
      if (this.o.hit?.(b.p, b.d, b.by, go)) continue
      b.p.addScaledVector(b.d, go)
      b.left -= go
      if (b.left <= 0) this.o.end?.(b.p, b.d, b.color)
      else keep.push(b)
    }
    this.list = keep
    keep.forEach((b, i) => {
      const long = Math.min(b.long, b.speed * b.age + 0.1)
      m4.compose(
        v.copy(b.p).addScaledVector(b.d, -long / 2),
        q.setFromUnitVectors(ahead, b.d),
        s.set(b.wide, b.wide, long),
      )
      this.mesh.setMatrixAt(i, m4)
      this.mesh.setColorAt(i, b.color)
    })
    this.mesh.count = keep.length
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
  clear() {
    this.list = []
    this.mesh.count = 0
  }
}
