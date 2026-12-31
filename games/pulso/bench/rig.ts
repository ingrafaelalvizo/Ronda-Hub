import * as T from 'three'
import { apparatus, cableColor, pin } from './models'
import { absolute, footprint, pose, snap, surfaces, type Mount } from './fittings'
import { catalog, type Part, type Wire } from './engine'
import type { BenchProps } from './Canvas'

function surface() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#286159'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 4 ? '#b0eed518' : '#b0eed543'
    ctx.fillRect(i * 32, 0, i % 4 ? 1 : 2, 1024)
    ctx.fillRect(0, i * 32, 1024, i % 4 ? 1 : 2)
  }
  for (let x = 0; x < 8; x++)
    for (let y = 0; y < 8; y++) {
      ctx.fillStyle = '#c0e6bc77'
      ctx.fillRect(x * 128 - 7, y * 128 - 1, 16, 3)
      ctx.fillRect(x * 128 - 1, y * 128 - 7, 3, 16)
    }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(128, 128)
  tex.anisotropy = 4
  return tex
}
type Shot = BenchProps & { labels: boolean; wires: boolean; connecting: boolean }
type Drag = {
  x: number
  y: number
  turn: number
  tilt: number
  pan: T.Vector3
  part?: Part
  right: boolean
  moved: boolean
  at?: Mount
}
export function createAssembly(canvas: HTMLCanvasElement, labels: HTMLElement, props: () => Shot) {
  const gl = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  })
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFShadowMap
  gl.shadowMap.autoUpdate = false
  gl.setPixelRatio(Math.min(1.6, devicePixelRatio))
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-9, 9, 6, -6, 0.1, 2300)
  scene.background = new T.Color(0x2b524e)
  const sun = new T.DirectionalLight(0xfff1d5, 2.55)
  sun.position.set(-5, 14, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 0.5, far: 60 })
  sun.shadow.normalBias = 0.024
  sun.shadow.bias = -0.0003
  const rim = new T.DirectionalLight(0xa3e0ff, 2.3)
  rim.position.set(1, 4, -6)
  const mat = surface()
  const floor = new T.Mesh(
    new T.PlaneGeometry(1024, 1024),
    new T.MeshStandardMaterial({ map: mat, roughness: 0.87 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(new T.HemisphereLight(0xfff8e5, 0xbce5e4, 1.75), sun, rim, floor)
  const art = apparatus()
  const models = new Map<number, ReturnType<typeof art.model> & { kind: string }>()
  const links = new T.Group()
  scene.add(links)
  function clearLinks() {
    for (const line of links.children as T.Mesh<T.BufferGeometry, T.Material>[]) {
      line.geometry.dispose()
      line.material.dispose()
    }
    links.clear()
  }
  function cable(w: Wire, help = false) {
    const a = models.get(w.from)!,
      b = models.get(w.to)!
    const start = a.root.localToWorld(pin(a.kind, true, w.out))
    const end = b.root.localToWorld(pin(b.kind, false, w.input))
    const lift = Math.min(2.8, 0.22 + start.distanceTo(end) * 0.135)
    const curve = new T.CubicBezierCurve3(
      start,
      start.clone().add(new T.Vector3(0, lift, 0)),
      end.clone().add(new T.Vector3(0, lift, 0)),
      end,
    )
    const color = help ? 0xe6ffaa : cableColor(catalog[a.kind].outputs[w.out])
    const tube = new T.Mesh(
      new T.TubeGeometry(curve, 24, help ? 0.052 : 0.038, 6, false),
      new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: help ? 0.6 : 0.09 }),
    )
    tube.castShadow = true
    links.add(tube)
  }
  const outline = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)),
    new T.LineBasicMaterial({ color: 0xffda61 }),
  )
  const ghost = new T.Mesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ color: 0xa2ffda, transparent: true, opacity: 0.42, depthWrite: false }),
  )
  ghost.visible = outline.visible = false
  scene.add(outline, ghost)
  let turn = -0.34,
    tilt = 0.81,
    size = 10,
    W = 1,
    H = 1,
    fitKey = '',
    structure = '',
    frame = 0,
    prev = performance.now(),
    dirty = true
  let drag: Drag | undefined,
    rot = 0,
    hover: string | undefined
  const aim = new T.Vector3(),
    ray = new T.Raycaster(),
    mouse = new T.Vector2()
  const rayAt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    mouse.set(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2)
    ray.setFromCamera(mouse, camera)
  }
  function fit() {
    const parts = props().s.board.parts
    const bound = new T.Box3()
    for (const p of parts) {
      const m = absolute(p, parts),
        [w, d] = footprint(p.kind)
      const x = m.turn % 2 ? d : w,
        z = m.turn % 2 ? w : d
      for (const sign of [-1, 1])
        bound.expandByPoint(new T.Vector3(m.x + (sign * x) / 2, 0, m.z + (sign * z) / 2))
    }
    if (bound.isEmpty()) bound.setFromCenterAndSize(new T.Vector3(), new T.Vector3(9, 1, 5))
    const dim = bound.getSize(new T.Vector3())
    bound.getCenter(aim)
    aim.y = parts.some((p) => p.kind === 'suit')
      ? 1.6
      : parts.some((p) => p.kind === 'car' || p.kind === 'flyer')
        ? 1.3
        : 0.58
    size = Math.max(8.25, ((dim.x + dim.z * 0.31 + 1.5) * H) / W, dim.z * 0.76 + dim.x * 0.27 + 3.45)
    dirty = true
  }
  function resize() {
    W = Math.max(1, canvas.clientWidth)
    H = Math.max(1, canvas.clientHeight)
    gl.setSize(W, H, false)
    fit()
  }
  const resizer = new ResizeObserver(resize)
  resizer.observe(canvas)
  resize()
  const transform = (m: Mount) => {
    const base = m.parent == null ? undefined : models.get(m.parent)
    const v = new T.Vector3(m.x, base ? surfaces[base.kind][2] : 0, m.z)
    const q = base?.root.getWorldQuaternion(new T.Quaternion())
    return {
      point: base ? base.root.localToWorld(v) : v,
      angle: (m.turn * Math.PI) / 2 + (q ? 2 * Math.atan2(q.y, q.w) : 0),
    }
  }
  function mount(turn: number, except?: number) {
    let best = Infinity,
      result: Mount | undefined
    const probe = (y: number, i?: number) => {
      const at = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), new T.Vector3())
      if (!at) return
      const dist = ray.ray.origin.distanceTo(at)
      if (dist >= best) return
      if (i !== undefined) {
        const q = models.get(i)!
        const [w, d] = surfaces[q.kind]
        q.root.worldToLocal(at)
        if (Math.abs(at.x) > w / 2 || Math.abs(at.z) > d / 2) return
      }
      best = dist
      result = { x: snap(at.x), z: snap(at.z), turn }
      if (i !== undefined) result.parent = i
    }
    probe(0)
    for (const [id, n] of models) {
      if (!surfaces[n.kind]) continue
      let object: T.Object3D | null = n.root
      while (object && object.userData.part !== except) object = object.parent
      if (except !== undefined && object) continue
      probe(n.root.getWorldPosition(new T.Vector3()).y + surfaces[n.kind][2], id)
    }
    return result
  }
  function highlight(at: Mount, kind: string) {
    const [w, d, h] = footprint(kind)
    const { point, angle } = transform(at)
    ghost.position.copy(point)
    ghost.position.y += h / 2 + 0.016
    ghost.scale.set(w, h, d)
    ghost.rotation.y = angle
    ghost.visible = true
  }
  function hit() {
    const objects = Array.from(models.values())
      .filter((n) => n.root.parent === scene)
      .map((n) => n.root)
    const found = ray.intersectObjects(objects, true).find((h) => h.object.castShadow)
    let n: T.Object3D | null | undefined = found?.object
    while (n && n.userData.part === undefined) n = n.parent
    return props().s.board.parts.find((p) => p.id === n?.userData.part)
  }
  function down(e: PointerEvent) {
    const { p, s, tool, readonly, send, cancel } = props()
    if (p.paused || drag) return
    rayAt(e)
    if (tool && e.button === 0 && !readonly) {
      const m = mount(rot)
      if (m) {
        // Leave room around each device in the schematic, even in tall builds.
        const parts = s.board.parts
        let i = 0
        while (
          parts.some(
            (n) =>
              Math.abs(n.x - ((i % 6) - 2.5) * 224) < 194 &&
              Math.abs(n.y - (Math.floor(i / 6) - 1) * 168) < 144,
          )
        )
          i++
        send({
          type: 'place',
          kind: tool,
          mount: m,
          x: ((i % 6) - 2.5) * 224,
          y: (Math.floor(i / 6) - 1) * 168,
        })
        if (!e.shiftKey) {
          cancel()
          ghost.visible = false
          rot = 0
        }
      }
      return
    }
    const right = e.button !== 0 || e.shiftKey
    drag = {
      x: e.clientX,
      y: e.clientY,
      turn,
      tilt,
      pan: aim.clone(),
      moved: false,
      right,
      part: right ? undefined : hit(),
    }
    canvas.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    const { tool, readonly } = props()
    rayAt(e)
    ghost.visible = false
    if (!drag) {
      if (tool && !readonly) {
        const at = mount(rot)
        if (at) highlight(at, tool)
      }
      canvas.style.cursor = tool ? 'crosshair' : hit() ? 'pointer' : 'grab'
      dirty = true
      return
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (Math.hypot(dx, dy) > 4) drag.moved = true
    if (!drag.moved) return
    if (drag.part && !readonly) {
      drag.at = mount(pose(drag.part).turn, drag.part.id)
      if (drag.at) highlight(drag.at, drag.part.kind)
    } else if (drag.right) {
      aim.copy(drag.pan)
      aim.x += ((-dx * Math.cos(turn) - dy * Math.sin(turn)) * size) / H
      aim.z += ((dx * Math.sin(turn) - dy * Math.cos(turn)) * size) / H
    } else {
      turn = drag.turn - dx * 0.008
      tilt = T.MathUtils.clamp(drag.tilt + dy * 0.008, 0.21, 1.565)
    }
    dirty = true
  }
  function up() {
    const { pick, send, readonly, trial, s } = props()
    const p = drag?.part
    if (drag && p && s.board.parts.some((q) => q.id === p.id)) {
      pick(p.id)
      if (drag.moved && drag.at && !readonly) send({ type: 'mount', id: p.id, mount: drag.at })
      else if (
        !drag.moved &&
        !props().connecting &&
        p.kind !== 'battery' &&
        catalog[p.kind].toggle &&
        (!readonly || trial)
      )
        send({ type: 'flip', id: p.id })
    }
    cancelDrag()
  }
  function cancelDrag() {
    drag = undefined
    ghost.visible = false
    dirty = true
  }
  function zoom(n: number) {
    size = T.MathUtils.clamp(size * n, 2.5, 550)
    dirty = true
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    zoom(Math.exp(T.MathUtils.clamp(e.deltaY * 0.001, -0.32, 0.32)))
  }
  function rotate() {
    const { selected, s, send, readonly } = props()
    if (readonly) return
    const p = s.board.parts.find((n) => n.id === selected)
    if (!p) {
      rot = (rot + 1) % 4
      ghost.rotation.y += Math.PI / 2
      dirty = true
      return
    }
    const m = pose(p)
    send({ type: 'mount', id: p.id, mount: { ...m, turn: (m.turn + 1) % 4 } })
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') cancelDrag()
    if (
      e.code === 'KeyR' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.repeat &&
      !(e.target as Element)?.closest('input,textarea,select')
    )
      rotate()
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', cancelDrag)
  canvas.addEventListener('wheel', wheel, { passive: false })
  window.addEventListener('keydown', key)
  function draw(now: number) {
    frame = requestAnimationFrame(draw)
    const opts = props(),
      { s, p, fit: version, selected, tip, tool } = opts
    const parts = s.board.parts
    const key = s.epoch + '/' + s.viewing + '/' + version
    const updated = key !== fitKey
    if (updated) {
      fitKey = key
      fit()
      cancelDrag()
    }
    if (tool !== hover) {
      hover = tool
      rot = 0
      ghost.visible = false
      dirty = true
    }
    const dt = Math.min(0.1, (now - prev) / 1000)
    if (!dirty && dt < 0.032) return
    prev = now
    const id = JSON.stringify([
      parts.map((n) => [n.id, n.kind, pose(n), n.value, n.on]),
      s.board.wires,
      tip,
      selected,
      opts.labels,
      opts.wires,
    ])
    const rebuild = structure !== id
    if (!dirty && !rebuild && (!s.running || p.paused) && lastSeen === s) return
    lastSeen = s
    if (rebuild) {
      structure = id
      for (const [id, n] of models)
        if (!parts.some((q) => q.id === id && q.kind === n.kind)) {
          n.root.removeFromParent()
          n.clean()
          models.delete(id)
        }
      for (const q of parts)
        if (!models.has(q.id)) {
          const model = art.model(q.kind)
          model.root.userData.part = q.id
          models.set(q.id, { ...model, kind: q.kind })
        }
      // Reparent in two passes so an undo that flips two supports never creates a temporary cycle.
      for (const n of models.values()) n.root.removeFromParent()
      for (const q of parts) {
        const n = models.get(q.id)!,
          m = pose(q)
        const a = m.parent === undefined ? undefined : models.get(m.parent)
        ;(a?.root ?? scene).add(n.root)
        n.root.position.set(m.x, a ? surfaces[a.kind][2] : 0, m.z)
        n.root.rotation.y = (m.turn * Math.PI) / 2
      }
      scene.updateMatrixWorld()
      gl.shadowMap.needsUpdate = true
    }
    const current = selected === undefined ? undefined : models.get(selected)
    outline.visible = !!current
    const animate = s.running && !p.paused && !p.reducedMotion
    let heightChanged = false
    for (const q of parts) {
      const node = models.get(q.id)!,
        r = s.readings[q.id]
      node.update(q, r, animate ? dt : 0)
      if (q.kind === 'flyer') {
        const m = pose(q),
          a = m.parent === undefined ? undefined : models.get(m.parent)
        const target = (a ? surfaces[a.kind][2] : 0) + Math.min(2.6, Math.log1p(r?.scene?.height ?? 0) * 0.88)
        const delta = target - node.root.position.y
        if (Math.abs(delta) > 0.002) {
          heightChanged = true
          node.root.position.y += animate ? delta * Math.min(1, dt * 9) : delta
          gl.shadowMap.needsUpdate = true
        }
      }
    }
    if (current) {
      const [w, d, h] = footprint(current.kind)
      current.root.getWorldPosition(outline.position)
      outline.position.y += h * 0.5
      current.root.getWorldQuaternion(outline.quaternion)
      outline.scale.set(w + 0.11, h + 0.12, d + 0.11)
    }
    if (rebuild || heightChanged) {
      clearLinks()
      if (opts.wires) for (const w of s.board.wires) cable(w)
      if (tip) cable(tip, true)
    }
    camera.position
      .set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt))
      .multiplyScalar(890)
      .add(aim)
    camera.lookAt(aim)
    camera.left = ((-size / 2) * W) / H
    camera.right = -camera.left
    camera.top = size / 2
    camera.bottom = -size / 2
    camera.updateProjectionMatrix()
    gl.render(scene, camera)
    const point = new T.Vector3()
    for (const el of Array.from(labels.children) as HTMLElement[]) {
      const n = models.get(Number(el.dataset.part))
      if (!n) continue
      n.root.getWorldPosition(point)
      const [w, d, h] = footprint(n.kind)
      if (surfaces[n.kind])
        point.add(
          new T.Vector3(0, 0, d / 2 + 0.26).applyQuaternion(n.root.getWorldQuaternion(new T.Quaternion())),
        )
      point.y += surfaces[n.kind] ? h * 0.6 : h + 0.2
      point.project(camera)
      const x = ((point.x + 1) * W) / 2,
        y = ((1 - point.y) * H) / 2
      el.style.transform = 'translate(-50%,-50%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
      el.hidden =
        ((w * H) / size < 53 && Number(el.dataset.part) !== selected) ||
        x < 0 ||
        x > W ||
        y < 20 ||
        y > H - 17
    }
    dirty = heightChanged
  }
  let lastSeen: Shot['s'] | undefined
  frame = requestAnimationFrame(draw)
  return {
    zoom,
    fit,
    rotate,
    top: () => {
      turn = 0
      tilt = 1.565
      dirty = true
    },
    reset: () => {
      turn = -0.34
      tilt = 0.81
      fit()
    },
    dispose() {
      cancelAnimationFrame(frame)
      resizer.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancelDrag)
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
      for (const m of models.values()) m.clean()
      clearLinks()
      art.dispose()
      sun.shadow.dispose()
      outline.geometry.dispose()
      outline.material.dispose()
      ghost.geometry.dispose()
      ghost.material.dispose()
      mat.dispose()
      floor.geometry.dispose()
      floor.material.dispose()
      gl.dispose()
    },
  }
}
