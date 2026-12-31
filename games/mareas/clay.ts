// Small modelling kit: merges painted primitives into one mesh, so a detailed prop costs one draw call.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { patch, type Surface } from '../common/render'
import type { World, Root } from '../common/stage'

type Turn = [x?: number, y?: number, z?: number]
const materials = new WeakMap<World, Map<string, T.MeshStandardMaterial>>()
export function paint(w: World, look: Surface = {}) {
  let all = materials.get(w)
  if (!all) materials.set(w, (all = new Map()))
  const key = JSON.stringify(look)
  let m = all.get(key)
  if (!m) {
    m = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: look.rough ?? 0.7,
      metalness: look.metal ?? 0,
      transparent: (look.opacity ?? 1) < 1,
      opacity: look.opacity ?? 1,
      side: look.opacity ? T.DoubleSide : T.FrontSide,
    })
    if (look.glow) {
      const glow = look.glow
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`,
        )
      }
      m.customProgramCacheKey = () => 'clay-glow' + glow
    } else patch(m, { detail: 0.3, ...look, bevel: 0 }, true)
    m.userData.shared = true
    all.set(key, m)
  }
  return m
}
export class Clay {
  private list: T.BufferGeometry[] = []
  add(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, turn: Turn = [], scale: Turn = []) {
    const flat = g.index ? g.toNonIndexed() : g.clone()
    for (const k of Object.keys(flat.attributes))
      if (k !== 'position' && k !== 'normal') flat.deleteAttribute(k)
    const c = new T.Color(color),
      n = flat.getAttribute('position').count,
      tint = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(tint, i * 3)
    flat.setAttribute('color', new T.BufferAttribute(tint, 3))
    flat.applyMatrix4(
      new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(turn[0] ?? 0, turn[1] ?? 0, turn[2] ?? 0)),
        new T.Vector3(scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1),
      ),
    )
    g.dispose()
    this.list.push(flat)
    return this
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, turn?: Turn, soft = 0.03) {
    return this.add(
      new RoundedBoxGeometry(w, h, d, 2, Math.min(soft, w / 2.1, h / 2.1, d / 2.1)),
      c,
      x,
      y,
      z,
      turn,
    )
  }
  orb(c: number, x: number, y: number, z: number, w: number, h = w, d = w, turn?: Turn, fine = 18) {
    return this.add(new T.SphereGeometry(0.5, fine, Math.ceil(fine * 0.7)), c, x, y, z, turn, [w, h, d])
  }
  rod(c: number, x: number, y: number, z: number, r: number, h: number, turn?: Turn, top = r, sides = 14) {
    return this.add(new T.CylinderGeometry(top, r, h, sides), c, x, y, z, turn)
  }
  pill(c: number, x: number, y: number, z: number, r: number, h: number, turn?: Turn) {
    return this.add(new T.CapsuleGeometry(r, h, 5, 12), c, x, y, z, turn)
  }
  ring(c: number, x: number, y: number, z: number, r: number, thick: number, turn?: Turn) {
    return this.add(new T.TorusGeometry(r, thick, 8, 28), c, x, y, z, turn)
  }
  // Merge into a geometry, or straight into a mesh
  geometry() {
    const g = mergeGeometries(this.list)!
    this.list.forEach((q) => q.dispose())
    this.list = []
    return g
  }
  mesh(w: World, parent: Root, look?: Surface) {
    const m = new T.Mesh(this.geometry(), paint(w, look))
    m.castShadow = !look?.opacity && !look?.glow
    m.receiveShadow = true
    parent.add(m)
    return m
  }
}
export function canvasMap(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
// Free a group built for one hole. Shared materials and kit shapes stay alive.
export function discard(w: World, g: Root) {
  g.removeFromParent()
  const shapes = new Set<T.BufferGeometry>(Object.values(w.shapes))
  g.traverse((n) => {
    if (n instanceof T.Sprite) {
      n.material.map?.dispose()
      n.material.dispose()
    }
    if (!(n instanceof T.Mesh)) return
    if (!shapes.has(n.geometry)) n.geometry.dispose()
    for (const m of [n.material].flat() as T.MeshStandardMaterial[])
      if (!m.userData.shared && !m.userData.finish) {
        m.map?.dispose()
        m.dispose()
      }
    if (n instanceof T.InstancedMesh) n.dispose()
  })
}
