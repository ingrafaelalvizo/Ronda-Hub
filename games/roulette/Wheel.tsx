import * as T from 'three'
import { useEffect, useRef } from 'react'
import type { Sound } from '../common/audio'
import { color, wheel, spinTime, type Table } from './rules'
import { arc, circle, dock, pose } from './motion'

// One high-resolution enamel dial serves both the WebGL and flat renderers.
function enamel() {
  const face = document.createElement('canvas')
  face.width = face.height = 1536
  const ctx = face.getContext('2d')!
  ctx.translate(768, 768)
  const disc = (radius: number, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, circle)
    ctx.fill()
  }
  const gold = ctx.createLinearGradient(-450, -420, 430, 440)
  ;['#7b471f', '#ffd38a', '#ffefb0', '#c88c46', '#ffdd9d', '#91501c'].forEach((c, i) =>
    gold.addColorStop(i / 5, c),
  )
  disc(768, gold)
  disc(750, '#4a2019')
  for (let i = 0; i < 80; i++) disc(748 - i, i % 4 === 1 ? '#5e281a' : '#77351e')
  disc(671, gold)
  disc(650, '#180f11')
  disc(607, gold)
  disc(600, '#271214')
  wheel.forEach((n, i) => {
    ctx.save()
    ctx.rotate(i * arc)
    const wedge = (r: number, fill: string) => {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, r, -Math.PI / 2 - arc * 0.5, -Math.PI / 2 + arc * 0.5)
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = '#f8c375'
      ctx.stroke()
    }
    const hue = color(n)
    wedge(595, { green: '#098155', red: '#ce253c', black: '#161723' }[hue])
    wedge(505, { green: '#075539', red: '#861328', black: '#0c0c16' }[hue])
    ctx.fillStyle = '#fff6e7'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 53px Georgia'
    ctx.fillText(String(n), 0, -548)
    ctx.restore()
  })
  disc(407, gold)
  const inlay = ctx.createRadialGradient(-75, -65, 25, 0, 0, 402)
  ;['#260d10', '#84371f', '#ae5931', '#5f251b', '#270e0e'].forEach((c, i) => inlay.addColorStop(i / 4, c))
  disc(392, inlay)
  for (let i = 0; i < 37; i++) {
    ctx.rotate(arc)
    ctx.beginPath()
    ctx.moveTo(0, -392)
    ctx.lineTo(0, -72)
    ctx.strokeStyle = '#ffe4af30'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  disc(356, gold)
  disc(351, inlay)
  disc(143, gold)
  disc(135, inlay)
  disc(107, gold)
  disc(86, '#44211c')
  return face
}
type Position = ReturnType<typeof pose>
function makeWheel(canvas: HTMLCanvasElement) {
  const face = enamel()
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) {
    const ctx = canvas.getContext('2d')!
    return {
      draw({ rotor, radius, ball }: Position) {
        ctx.resetTransform()
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.translate(canvas.width / 2, canvas.height / 2)
        ctx.scale(canvas.width / 2, canvas.height / 2)
        ctx.rotate(rotor)
        ctx.drawImage(face, -1, -1, 2, 2)
        ctx.rotate(ball - rotor)
        ctx.beginPath()
        ctx.arc(0, -radius, 0.04, 0, circle)
        ctx.fillStyle = '#fff'
        ctx.fill()
      },
      resize(w: number, h: number) {
        canvas.width = w * 2
        canvas.height = h * 2
      },
      dispose() {},
    }
  }
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(28, 1, 0.1, 12)
  const rotor = new T.Group()
  scene.add(rotor)
  const key = new T.DirectionalLight(0xffefda, 2.2)
  key.position.set(-3, 5, 3)
  const rim = new T.DirectionalLight(0xffcb94, 1.8)
  rim.position.set(2, 1, -3)
  scene.add(key, rim, new T.HemisphereLight(0xfff4ea, 0x8e454d, 1.5))
  const gold = new T.MeshPhongMaterial({ color: 0xde9041, specular: 0xfff9c4, shininess: 35 })
  const mahogany = new T.MeshPhongMaterial({ color: 0x621e0c, specular: 0x894920, shininess: 50 })
  const tex = new T.CanvasTexture(face)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  function mesh(geo: T.BufferGeometry, mat: T.Material, y: number, parent: T.Object3D = rotor) {
    const m = new T.Mesh(geo, mat)
    m.position.y = y
    parent.add(m)
    return m
  }
  mesh(new T.CylinderGeometry(1, 0.95, 0.14, 128), mahogany, -0.079, scene)
  mesh(
    new T.PlaneGeometry(2, 2),
    new T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5 }),
    0,
  ).rotation.x = -Math.PI / 2
  for (const [radius, width, h] of [
    [0.982, 0.023, 0.022],
    [0.939, 0.044, 0.018],
    [0.883, 0.014, 0.018],
    [0.798, 0.009, 0.009],
    [0.66, 0.007, 0.005],
    [0.527, 0.014, 0.011],
    [0.478, 0.005, 0.004],
    [0.144, 0.018, 0.013],
  ]) {
    mesh(new T.TorusGeometry(radius, width, 12, 128), radius === 0.939 ? mahogany : gold, h).rotation.x =
      -Math.PI / 2
  }
  const bars = new T.InstancedMesh(new T.BoxGeometry(0.008, 0.036, 0.13), gold, 37)
  wheel.forEach((_, i) => {
    const a = (i + 0.5) * arc
    bars.setMatrixAt(
      i,
      new T.Matrix4().makeRotationY(-a).setPosition(0.594 * Math.sin(a), 0.014, -0.594 * Math.cos(a)),
    )
  })
  rotor.add(bars)
  mesh(new T.CylinderGeometry(0.058, 0.13, 0.085, 48), gold, 0.05)
  mesh(new T.CylinderGeometry(0.036, 0.049, 0.17, 32), gold, 0.154)
  mesh(new T.SphereGeometry(0.068, 32, 20), gold, 0.248)
  for (let i = 0; i < 4; i++) {
    const arm = new T.Group()
    arm.rotation.y = (i * Math.PI) / 2
    rotor.add(arm)
    const handle = mesh(new T.CylinderGeometry(0.011, 0.023, 0.226, 24), gold, 0.164, arm)
    handle.rotation.z = Math.PI / 2
    handle.position.x = 0.112
    mesh(new T.SphereGeometry(0.037, 24, 12), gold, 0.164, arm).position.x = 0.227
  }
  const marble = mesh(
    new T.SphereGeometry(0.04, 32, 24),
    new T.MeshPhongMaterial({ color: 0xfffdfa, specular: 0xffffff, emissive: 0x676550 }),
    0,
    scene,
  )
  const shadow = mesh(
    new T.CircleGeometry(0.046, 32),
    new T.MeshBasicMaterial({ color: 0x100411, opacity: 0.6, transparent: true }),
    0.002,
    scene,
  )
  shadow.rotation.x = -Math.PI / 2
  return {
    resize(w: number, h: number) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    },
    draw({ rotor: angle, radius, ball, bounce }: Position, x: number, y: number) {
      rotor.rotation.y = -angle
      marble.position.set(radius * Math.sin(ball), 0.045 + bounce, -radius * Math.cos(ball))
      shadow.position.set(marble.position.x + 0.008, 0.003, marble.position.z - 0.006)
      const tilt = 0.54 + y * 0.09
      const distance = Math.max(3.78, 4.21 / camera.aspect)
      camera.position.set(x * 0.18, Math.cos(tilt) * distance, Math.sin(tilt) * distance)
      camera.lookAt(0, 0, 0.1)
      renderer.render(scene, camera)
    },
    dispose() {
      scene.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose()
          m.material.dispose()
          if (m instanceof T.InstancedMesh) m.dispose()
        }
      })
      tex.dispose()
      renderer.dispose()
    },
  }
}
export default function Wheel({
  s,
  sound,
  still,
  now,
  spin,
}: {
  s: Table
  sound: Sound
  still: boolean
  now: () => number
  spin?: (power: number) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; t: number } | null>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const latest = useRef({ s, still, now })
  latest.current = { s, still, now }
  useEffect(() => {
    const el = canvas.current!,
      wheel = makeWheel(el)
    let frame = 0,
      last = '',
      click = 0
    const resize = new ResizeObserver(() => {
      wheel.resize(Math.max(1, el.clientWidth), Math.max(1, el.clientHeight))
      last = ''
    })
    resize.observe(el)
    function draw() {
      const { s, still, now } = latest.current
      const spinning = s.phase === 'spin'
      const t = spinning ? Math.min(1, Math.max(0, 1 - (s.until - now()) / spinTime)) : 1
      const { x, y } = still ? { x: 0, y: 0 } : pointer.current
      const progress = still && t < 0.92 ? 0 : t
      const key = [progress, x, y, s.result, s.phase].join('/')
      if (key !== last) {
        const previous = s.history[0] ?? -1
        const p =
          s.result < 0
            ? { rotor: 0, ball: dock, radius: 0.844, bounce: 0 }
            : pose(previous, s.result, progress, s.power)
        wheel.draw(p, x, y)
        if (spinning && t < 0.87 && !still) {
          const step = Math.floor((p.ball - p.rotor) / (arc * (t < 0.52 ? 9 : 2)))
          if (step !== click)
            sound.play('tap', { gain: 0.4, rate: 1 + t, pan: Math.sin(p.ball) * 0.6, gap: 0.032 })
          click = step
        }
        last = key
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      wheel.dispose()
    }
  }, [sound])
  return (
    <canvas
      ref={canvas}
      className="rl-wheel"
      data-flick={!!spin}
      aria-label="Roulette wheel"
      onPointerDown={(e) => {
        if (!spin) return
        drag.current = { x: e.clientX, y: e.clientY, t: performance.now() }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        pointer.current = {
          x: ((e.clientX - r.left) / r.width) * 2 - 1,
          y: ((e.clientY - r.top) / r.height) * 2 - 1,
        }
      }}
      onPointerLeave={() => (pointer.current = { x: 0, y: 0 })}
      onPointerCancel={() => (drag.current = null)}
      onPointerUp={(e) => {
        const start = drag.current
        drag.current = null
        if (!start) return
        const d = Math.hypot(e.clientX - start.x, e.clientY - start.y)
        if (d > 48) spin?.(Math.min(1, d / Math.max(1, performance.now() - start.t)))
      }}
    />
  )
}
