import * as T from 'three'
import { apparatus, cableColor, pin } from '../models'
import { catalog } from '../engine'
import { terrain } from './course'
import type { TestView } from './trial'
import { yard } from './yard'

export function renderTest(canvas: HTMLCanvasElement, read: () => TestView, reduced: boolean) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.setPixelRatio(Math.min(1.5, devicePixelRatio))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.08, 380)
  function size() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    gl.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const resize = new ResizeObserver(size)
  resize.observe(canvas)
  size()
  const { rig } = read(),
    k = rig.kind
  const course = yard(scene, k)
  const models = apparatus()
  const player = new T.Group()
  const body = models.model(k)
  player.add(body.root)
  scene.add(player)
  const scale = k === 'suit' ? 0.55 : k === 'arm' ? 0.48 : 0.34
  body.root.scale.setScalar(scale)
  body.root.rotation.y = k === 'factory' || k === 'rocket' ? 0 : k === 'suit' ? Math.PI : Math.PI * 0.5
  if (k === 'arm') body.root.position.set(-1.25 * scale, 0, 2.7 * scale)
  const shadow = body.penumbra.clone()
  shadow.position.set(0, 0.055, 0)
  shadow.scale.set(3.6, 5.4, 1)
  scene.add(shadow)
  body.penumbra.visible = false
  const modules = rig.modules.map((m) => {
    const model = models.model(m.part.kind)
    const root = model.root
    root.position.set(m.x, m.y, m.z)
    root.rotation.y = (m.turn * Math.PI) / 2
    body.root.add(root)
    return { m, model }
  })
  // Bend cables in chassis space, so rotating the machine doesn't move the
  // plugs and a broken connection disappears with its loose module.
  const sockets = new Map(modules.map(({ m, model }) => [m.part.id, { part: m.part, root: model.root }]))
  const wirePaint = new Map<string, T.MeshStandardMaterial>()
  const cables = rig.wires.map((w) => {
    const from = sockets.get(w.from),
      to = sockets.get(w.to)
    const port = catalog[from?.part.kind ?? k].outputs[w.out]
    if (!wirePaint.has(port)) wirePaint.set(port, new T.MeshStandardMaterial({ color: cableColor(port) }))
    const start = pin(from?.part.kind ?? k, true, w.out),
      end = pin(to?.part.kind ?? k, false, w.input)
    if (from) start.applyQuaternion(from.root.quaternion).add(from.root.position)
    if (to) end.applyQuaternion(to.root.quaternion).add(to.root.position)
    const arc = start.clone().lerp(end, 0.5)
    arc.y = Math.max(start.y, end.y) + 0.8
    const curve = new T.QuadraticBezierCurve3(start, arc, end)
    const cord = new T.Mesh(new T.TubeGeometry(curve, 10, 0.045, 5), wirePaint.get(port))
    body.root.add(cord)
    return { cord, loose: w.to === rig.detachable || w.from === rig.detachable }
  })
  const jets = [-1, 1].map((sign) => {
    const nozzle = new T.Mesh(new T.ConeGeometry(0.25, 1, 9), new T.MeshBasicMaterial({ color: 0xffb62f }))
    nozzle.position.x = sign * 3.7 * scale
    nozzle.rotation.z = Math.PI
    player.add(nozzle)
    return nozzle
  })
  const smooth = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, reach: 0 }
  let request = 0,
    prev = 0,
    lastT = 0
  const aim = new T.Vector3()
  const shadowAngle = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)
  function draw(now: number) {
    request = requestAnimationFrame(draw)
    const view = read(),
      s = view.state
    const dt = Math.min(0.05, (now - prev) / 1000)
    const blend = prev && s.t >= lastT && !s.paused && !s.result ? 1 - Math.exp(-dt * 24) : 1
    for (const prop of Object.keys(smooth) as (keyof typeof smooth)[])
      smooth[prop] += (s[prop] - smooth[prop]) * blend
    const { x, y, z, yaw, roll, pitch, reach } = smooth
    const active = s.t > 0 && !s.paused && !s.result
    const run = active ? dt : 0
    const rpm = Math.abs(s.speed) * 52 + Math.abs(s.vy) * 120 + s.throttle * 860
    const reading = { out: [0, rpm], label: Math.round(s.speed * 3.6) + ' km/h', active }
    body.update(rig.body, reading, run)
    player.position.set(x, y + (k === 'rover' ? 0.24 : k === 'rocket' || k === 'robot' ? 0.33 : 0.065), -z)
    player.rotation.set(pitch, -yaw, roll, 'YXZ')
    const ground = terrain(k, x, z)
    shadow.position.set(x, ground + 0.056, -z)
    shadow.rotation.order = 'YXZ'
    shadow.rotation.y = -yaw
    if (k === 'rover') shadow.quaternion.copy(player.quaternion).multiply(shadowAngle)
    shadow.visible = k !== 'arm' && k !== 'factory' && k !== 'sub'
    if (k === 'arm') {
      player.rotation.y = 0
      body.articulate?.(-yaw, reach / scale, s.held)
    }
    if (k === 'factory') player.position.set(-4.25, 0, 0.31)
    jets.forEach((j) => {
      j.visible = k === 'rocket' && s.throttle > 0.05
      j.scale.y = (1.5 + Math.sin(s.t * 31) * 0.2) * s.throttle
      j.position.y = -j.scale.y / 2 + 0.08
    })
    for (const { cord, loose } of cables) cord.visible = !loose || !s.lostAt
    for (const { m, model } of modules) {
      model.update(m.part, reading, run)
      if (m.part.id !== rig.detachable) continue
      const time = s.lostAt ? s.t - s.lostAt : 0
      if (time > 0 && time < 1.5) {
        if (model.root.parent !== scene) scene.attach(model.root)
        model.root.position.y = Math.max(ground + 0.05, model.root.position.y + (3.9 - time * 9.81) * run)
        model.root.rotation.x += run * 4
      } else {
        if (model.root.parent !== body.root) {
          body.root.add(model.root)
          model.root.scale.setScalar(1)
          model.root.position.set(m.x, m.y, m.z)
          model.root.rotation.set(0, (m.turn * Math.PI) / 2, 0)
        }
        model.root.visible = !s.lostAt
      }
    }
    course(view, reduced ? 0 : dt)
    if (k === 'arm' || k === 'factory') {
      camera.position.set(0, k === 'arm' ? 13 : 16, k === 'arm' ? 7 : 12)
      aim.set(0, 0, k === 'arm' ? -2 : -0.45)
    } else if (k === 'rocket') {
      camera.position.set(x * 0.45, y + 4, 10)
      aim.set(x * 0.35, y + 1.85, 0)
    } else {
      const front = Math.cos(yaw),
        right = Math.sin(yaw)
      const robot = k === 'robot'
      const back = robot ? 5.2 : 7.8
      const height = robot ? 8.4 : k === 'suit' ? 4.1 : k === 'sub' ? 5.3 : 4.45
      camera.position.set(x - back * right, y + height, -z + back * front)
      aim.set(
        x + 3.7 * right,
        y + (robot ? 0 : k === 'sub' ? 0.15 : k === 'drone' || k === 'flyer' ? 1.68 : 1.05),
        -z - 3.7 * front,
      )
    }
    camera.lookAt(aim)
    gl.render(scene, camera)
    prev = now
    lastT = s.t
  }
  request = requestAnimationFrame(draw)
  return () => {
    cancelAnimationFrame(request)
    resize.disconnect()
    for (const m of modules) m.model.clean()
    body.clean()
    models.dispose()
    const dispose = new Set<{ dispose: () => void }>()
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        dispose.add(obj.geometry)
        for (const m of [obj.material].flat()) dispose.add(m)
        if (obj instanceof T.InstancedMesh) dispose.add(obj)
      }
    })
    dispose.forEach((value) => value.dispose())
    scene.clear()
    gl.dispose()
  }
}
