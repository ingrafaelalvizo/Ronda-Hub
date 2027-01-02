// Draws everything that was sculpted: one mesh per model and detail level, filled every frame with what the camera can see.
import * as T from 'three'
import { sculpture } from './sculpted'

export type Item = {
  id: number
  layer: number
  kind: string
  at: T.Matrix4
  x: number
  y: number
  z: number
  r: number
  tint?: T.Color
  move?: (out: T.Matrix4, t: number, near: number) => void
}
type Set3 = { mesh: (T.InstancedMesh | undefined)[]; ids: number[][]; n: number[]; r: number }
const frustum = new T.Frustum(),
  seen = new T.Matrix4(),
  ball = new T.Sphere(),
  m4 = new T.Matrix4(),
  white = new T.Color(1, 1, 1)
// These give their own light or are too thin to shade anything.
const noShadow = ['icicle', 'prop/glowworm', 'prop/mushroom', 'prop/page', 'find/harvest']
export class Crowd {
  group = new T.Group()
  private sets = new Map<string, Set3>()
  private items = new Map<number, Item>()
  constructor(
    private material: T.Material,
    private shape: (kind: string, far?: number) => T.BufferGeometry = sculpture,
  ) {}
  add(i: Omit<Item, 'x' | 'y' | 'z' | 'r'>) {
    const e = i.at.elements,
      s = this.shape(i.kind).boundingSphere!,
      c = s.center.clone().applyMatrix4(i.at)
    this.items.set(i.id, { ...i, x: c.x, y: c.y, z: c.z, r: s.radius * Math.hypot(e[0], e[1], e[2]) })
    if (!this.sets.has(i.kind))
      this.sets.set(i.kind, { mesh: [], ids: [[], [], []], n: [0, 0, 0], r: s.radius })
  }
  remove(id: number) {
    this.items.delete(id)
  }
  has(id: number) {
    return this.items.has(id)
  }
  drop(layer: number) {
    for (const [id, i] of this.items) if (i.layer === layer) this.items.delete(id)
  }
  private mesh(kind: string, s: Set3, l: number, need: number) {
    let m = s.mesh[l]
    if (!m || m.instanceMatrix.count < need) {
      const old = m
      m = new T.InstancedMesh(this.shape(kind, l), this.material, Math.max(4, Math.ceil(need * 1.5)))
      m.setColorAt(0, white)
      m.frustumCulled = false
      m.castShadow = l < 2 && !noShadow.includes(kind)
      m.receiveShadow = true
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.group.add(m)
      s.mesh[l] = m
      s.ids[l].length = 0
      if (old) {
        old.removeFromParent()
        old.dispose()
      }
    }
    return m
  }
  update(camera: T.PerspectiveCamera, t: number) {
    frustum.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const c = camera.position,
      show = new Map<string, Item[][]>()
    for (const i of this.items.values()) {
      const d = Math.hypot(i.x - c.x, i.y - c.y, i.z - c.z) - i.r
      // Whatever is close stays, for its shadow
      if (
        d > 46 ||
        (d > 3.5 && !frustum.intersectsSphere(ball.set(ball.center.set(i.x, i.y, i.z), i.r * 1.3)))
      )
        continue
      let s = show.get(i.kind)
      if (!s) show.set(i.kind, (s = [[], [], []]))
      const k = d / (1.2 + i.r * 5)
      s[k < 1 ? 0 : k < 4 ? 1 : 2].push(i)
    }
    for (const [kind, s] of this.sets) {
      const list = show.get(kind)
      for (let l = 0; l < 3; l++) {
        const now = list?.[l],
          m = now?.length ? this.mesh(kind, s, l, now.length) : s.mesh[l]
        if (!m) continue
        m.visible = !!now?.length
        m.count = now?.length ?? 0
        if (!now?.length) {
          s.ids[l].length = 0
          continue
        }
        const ids = s.ids[l]
        let fresh = ids.length !== now.length
        now.forEach((i, k) => {
          const same = ids[k] === i.id
          if (same && !i.move) return
          ids[k] = i.id
          fresh = true
          if (i.move) {
            i.move(m4.copy(i.at), t, l)
            m.setMatrixAt(k, m4)
          } else m.setMatrixAt(k, i.at)
          if (!same) {
            m.setColorAt(k, i.tint ?? white)
            m.instanceColor!.needsUpdate = true
          }
        })
        ids.length = now.length
        if (fresh) m.instanceMatrix.needsUpdate = true
      }
    }
  }
  dispose() {
    for (const s of this.sets.values()) for (const m of s.mesh) m?.dispose()
  }
}
