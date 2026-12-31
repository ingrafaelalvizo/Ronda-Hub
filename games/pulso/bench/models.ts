import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { catalog, portType, type Part, type Reading } from './engine'
import { footprint, surfaces } from './fittings'
import { isKit } from './field/machines'

export const cableColor = (port: string) =>
  ({ power: 0xff7348, signal: 0xffc63d, video: 0x49caff, shaft: 0xcb9aff, lan: 0x35efb4 })[portType(port)]
const black = 0x182331,
  coal = 0x304150,
  white = 0xede8cc,
  steel = 0xb6c6c9,
  yellow = 0xffb837,
  red = 0xef5744,
  mint = 0x71e5b4,
  blue = 0x3d9ac2,
  pcb = 0x22796c,
  gold = 0xf4ad5a
const TAU = Math.PI * 2
export function pin(kind: string, out: boolean, i: number) {
  const names = catalog[kind][out ? 'outputs' : 'inputs']
  const [width, depth] = footprint(kind)
  return new T.Vector3(
    (out ? 1 : -1) * (width / 2 - 0.09),
    surfaces[kind]?.[2] ?? 0.26,
    (i - (names.length - 1) / 2) * Math.min(0.34, (depth - 0.2) / names.length),
  )
}
export function apparatus() {
  const shapes = new Map<string, T.BufferGeometry>(),
    paints = new Map<number, T.Material>()
  function form(f: string, make: () => T.BufferGeometry) {
    if (!shapes.has(f)) shapes.set(f, make())
    return shapes.get(f)!
  }
  function paint(c: number) {
    if (!paints.has(c))
      paints.set(
        c,
        new T.MeshStandardMaterial({
          color: c,
          metalness: c === steel ? 0.65 : 0.17,
          roughness: c === steel ? 0.28 : 0.53,
        }),
      )
    return paints.get(c)!
  }
  function mesh(
    g: T.Object3D,
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    c: number | T.Material,
  ) {
    const m = new T.Mesh(shape, typeof c === 'number' ? paint(c) : c)
    m.position.set(x, y, z)
    g.add(m)
    m.castShadow = m.receiveShadow = true
    return m
  }
  function box(
    g: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number | T.Material,
    r = 0.055,
  ) {
    const shape = r
      ? form(
          [w, h, d, r].join('/'),
          () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 3, d / 3, h / 3)),
        )
      : form('cube', () => new T.BoxGeometry())
    const m = mesh(g, shape, x, y, z, c)
    if (!r) m.scale.set(w, h, d)
    return m
  }
  function disk(
    g: T.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: number | T.Material,
  ) {
    const m = mesh(
      g,
      form('round', () => new T.CylinderGeometry(1, 1, 1, 28)),
      x,
      y,
      z,
      c,
    )
    m.scale.set(r, h, r)
    return m
  }
  function group(g: T.Object3D, x: number, y: number, z: number) {
    const n = new T.Group()
    n.position.set(x, y, z)
    g.add(n)
    return n
  }
  const shadow = document.createElement('canvas')
  shadow.width = shadow.height = 64
  const ctx = shadow.getContext('2d')!,
    shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  shade.addColorStop(0, '#000b')
  shade.addColorStop(0.58, '#0008')
  shade.addColorStop(1, '#0000')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 64, 64)
  const spot = new T.CanvasTexture(shadow)
  const shadowPaint = new T.MeshBasicMaterial({ transparent: true, map: spot, depthWrite: false })
  function model(kind: string) {
    const root = new T.Group(),
      [w, d, h] = footprint(kind)
    const penumbra = mesh(
      root,
      form('contact', () => new T.PlaneGeometry()),
      0,
      0.012,
      0,
      shadowPaint,
    )
    penumbra.scale.set(w * 1.55, d * 1.62, 1)
    penumbra.rotation.x = -Math.PI / 2
    penumbra.castShadow = penumbra.receiveShadow = false
    const moving: T.Group[] = [],
      controls: T.Object3D[] = []
    const light = new T.MeshStandardMaterial({ color: mint, emissive: mint })
    let clean = () => light.dispose()
    let show: ((v: string) => void) | undefined
    function screen(x: number, y: number, z: number, width: number, height: number, tilt = 0) {
      const face = document.createElement('canvas')
      face.width = 384
      face.height = 120
      const ctx = face.getContext('2d')!,
        map = new T.CanvasTexture(face)
      map.colorSpace = T.SRGBColorSpace
      const material = new T.MeshBasicMaterial({ map })
      const m = mesh(
        root,
        form('screen', () => new T.PlaneGeometry()),
        x,
        y,
        z,
        material,
      )
      m.scale.set(width, height, 1)
      m.rotation.x = tilt
      const release = clean
      clean = () => {
        material.dispose()
        map.dispose()
        release()
      }
      let last = ''
      show = (v) => {
        if (v === last) return
        last = v
        ctx.fillStyle = '#0d2532'
        ctx.fillRect(0, 0, 384, 120)
        ctx.fillStyle = '#83ffbd'
        ctx.font = 'bold 74px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(v, 192, 84, 359)
        map.needsUpdate = true
      }
      show('—')
    }
    function rotor(g: T.Group, x: number, y: number, z: number, r: number) {
      const blade = group(g, x, y, z)
      moving.push(blade)
      for (let i = 0; i < 3; i++)
        box(blade, 0, 0, 0, 0.16, 0.07, r * 1.8, i === 0 ? yellow : steel, 0.025).rotation.y =
          (i * Math.PI) / 3
      disk(blade, 0, 0.075, 0, 0.15, 0.12, black)
    }
    if (!surfaces[kind]) {
      box(root, 0, 0.105, 0, w, 0.21, d, kind === 'suit' ? coal : pcb, 0.08)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) disk(root, a * (w / 2 - 0.135), 0.22, b * (d / 2 - 0.13), 0.05, 0.025, gold)
      disk(root, 0.5, 0.225, 0.58, 0.066, 0.04, light)
    }
    let articulate: ((yaw: number, reach: number, held: boolean) => void) | undefined
    if (['car', 'flyer', 'rover', 'robot', 'drone'].includes(kind)) {
      const flies = kind === 'flyer' || kind === 'drone',
        body =
          kind === 'robot'
            ? mint
            : kind === 'rover'
              ? red
              : kind === 'drone'
                ? blue
                : flies
                  ? 0x9875dc
                  : 0xf1a633
      box(root, 0, 0.62, 0, 8.65, 0.84, 4.28, coal, 0.35)
      box(root, 0, h - 0.26, 0, w, 0.5, d, body, 0.2)
      box(root, 0, h - 0.055, 0, 8.38, 0.11, 4.8, black)
      if (kind === 'robot' || kind === 'rover') {
        disk(root, 3.15, h + 0.69, 1.35, 0.19, 1.38, steel)
        box(root, 3.15, h + 1.48, 1.35, 1.1, 0.77, 1.74, body, 0.13)
        for (const z of [0.96, 1.74]) box(root, 3.71, h + 1.48, z, 0.08, 0.37, 0.45, light)
      }
      for (const a of [-1, 1]) {
        if (kind === 'rover') {
          const hub = group(root, 0, 0.85, a * 2.53)
          hub.rotation.x = Math.PI / 2
          disk(hub, 0, 0, 0, 0.88, 0.86, black)
          disk(hub, 0, 0, 0, 0.54, 0.93, body)
        }
        if (kind === 'drone') box(root, a * 3, 0.65, 0, 0.73, 0.4, 6.3, steel)
        box(root, 0, 0.66, a * 2.37, 4.1, 0.36, 0.3, body)
        box(root, 0, 0.68, a * 2.54, 3.1, 0.09, 0.04, white)
        for (const b of [-1, 1]) {
          box(root, a * 4.46, h - 0.22, b * 1.52, 0.16, 0.21, 0.86, a > 0 ? white : red)
          const hub = group(root, a * 3, flies ? 0.7 : 0.88, b * (flies ? 3.12 : 2.52))
          if (flies) {
            disk(hub, 0, 0, 0, 1.01, 0.32, coal)
            disk(hub, 0, 0.17, 0, 0.9, 0.035, light)
            disk(hub, 0, 0.2, 0, 0.77, 0.045, black)
            rotor(hub, 0, 0.29, 0, 0.8)
          } else {
            hub.rotation.x = Math.PI / 2
            disk(hub, 0, 0, 0, 0.88, 0.76, black)
            disk(hub, 0, 0, 0, 0.61, 0.8, steel)
            const rim = group(hub, 0, 0.42 * b, 0)
            moving.push(rim)
            disk(rim, 0, 0, 0, 0.5, 0.02, coal)
            for (let i = 0; i < 3; i++)
              box(rim, 0, 0, 0, 0.115, 0.06, 1.05, steel).rotation.y = (i * Math.PI) / 3
            disk(rim, 0, 0, 0, 0.175, 0.1, body)
          }
        }
      }
    } else if (isKit(kind)) {
      box(root, 0, 0.53, 0, 8.53, 0.8, 4.54, coal, 0.3)
      box(root, 0, h - 0.25, 0, w, 0.5, d, kind === 'sub' ? yellow : kind === 'rocket' ? white : blue, 0.16)
      for (const a of [-1, 1]) box(root, 0, 0.72, a * 2.3, 7, 0.21, 0.16, light)
      if (kind === 'sub') {
        box(root, 4.36, 1.08, 0, 1.42, 1.7, 3.8, yellow, 0.56)
        box(root, 4.8, 1.13, 0, 0.73, 0.76, 2.72, black, 0.31)
        box(root, -3, 0.68, 0, 1.4, 0.15, 7.7, yellow)
        const prop = group(root, -4.64, 1.21, 0)
        prop.rotation.z = Math.PI / 2
        disk(prop, 0, 0, 0, 0.48, 0.64, steel)
        rotor(prop, 0, 0.38, 0, 1.5)
      } else if (kind === 'rocket') {
        for (const a of [-1, 1]) {
          const x = a * 3.7
          disk(root, x, h + 1.65, 0, 0.62, 3.3, white)
          disk(root, x, h + 2.48, 0, 0.66, 0.61, red)
          disk(root, x, h + 3.38, 0, 0.52, 0.27, black)
          mesh(
            root,
            form('nose', () => new T.ConeGeometry(0.64, 1.36, 18)),
            x,
            h + 4.13,
            0,
            red,
          )
          box(root, x + a * 0.69, h + 0.13, 0, 0.97, 2, 0.3, red).rotation.z = -a * 0.35
          disk(root, x, 0.37, 0, 0.84, 0.73, coal)
        }
      } else if (kind === 'arm') {
        const turret = group(root, 2.7, h, 1.25)
        disk(turret, 0, 1.28, 0, 0.58, 2.56, steel)
        const boom = group(turret, 0, 2.66, 0)
        box(boom, 0.5, 0, 0, 1, 0.76, 0.74, yellow)
        box(boom, 0.5, 0.39, 0, 0.9, 0.05, 0.22, black)
        disk(turret, 0, 3.05, 0, 0.63, 0.24, coal)
        disk(turret, 0, 3.18, 0, 0.39, 0.14, light)
        const claw = group(turret, 0, 2.66, 0)
        disk(claw, 0, -0.69, 0, 0.24, 1.69, coal)
        const jaw = [-1, 1].map((i) => box(claw, 0, -1.78, i * 0.65, 0.58, 0.91, 0.18, yellow))
        articulate = (yaw, length, closed) => {
          turret.rotation.y = yaw
          boom.scale.x = length
          claw.position.x = length
          jaw.forEach((n, i) => (n.position.z = (i ? 1 : -1) * (closed ? 1.24 : 1.59)))
        }
        articulate(-2.95, 4.8, false)
      } else {
        box(root, 0, h + 0.11, 0, 8.8, 0.2, 1.25, black)
        for (let i = -4; i <= 4; i++) {
          const roller = group(root, i, h + 0.29, 0)
          roller.rotation.x = Math.PI / 2
          disk(roller, 0, 0, 0, 0.31, 1.19, steel)
        }
        for (const a of [-1, 1]) {
          box(root, 1.5, h + 1, a * 0.81, 0.42, 2, 0.33, yellow)
          box(root, 1.5, h + 1.94, 0, 0.4, 0.23, 2.1, yellow)
        }
        box(root, 1.5, h + 1.77, 0, 0.26, 0.19, 0.77, light)
      }
    } else if (surfaces[kind]) {
      box(root, 0, h / 2, 0, w, h, d, kind === 'plate' ? pcb : steel, 0.12)
      for (let x = -w / 2 + 0.32; x < w / 2; x += 0.74)
        for (let z = -d / 2 + 0.32; z < d / 2; z += 0.74) disk(root, x, h, z, 0.085, 0.012, coal)
    } else if (kind === 'battery') {
      box(root, 0, 0.52, 0, 1.22, 0.65, 1, yellow, 0.1)
      box(root, 0, 0.84, 0, 1.3, 0.13, 1.1, coal)
      for (const i of [-1, 1]) {
        disk(root, i * 0.38, 0.95, -0.26, 0.13, 0.15, i > 0 ? red : black)
        box(root, i * 0.38, 1.034, -0.26, 0.17, 0.018, 0.034, white, 0)
        if (i > 0) box(root, i * 0.38, 1.034, -0.26, 0.034, 0.018, 0.17, white, 0)
      }
      box(root, 0, 0.53, 0.51, 0.64, 0.29, 0.02, black)
      box(root, 0, 0.53, 0.525, 0.52, 0.19, 0.018, light)
    } else if (kind === 'motor') {
      const drive = group(root, 0, 0.68, 0)
      drive.rotation.z = -Math.PI / 2
      disk(drive, 0, 0, 0, 0.48, 0.94, steel)
      for (const a of [-1, 1]) disk(drive, 0, 0.51 * a, 0, 0.49, 0.135, coal)
      disk(drive, 0, 0.66, 0, 0.12, 0.27, steel)
      const arm = group(drive, 0, 0.74, 0)
      moving.push(arm)
      box(arm, 0, 0, 0, 0.12, 0.12, 0.68, yellow)
      for (let i = 0; i < 5; i++) disk(drive, 0, (i - 2) * 0.147, 0, 0.5, 0.032, black)
    } else if (kind === 'flywheel' || kind === 'cooler' || kind === 'core') {
      const core = kind === 'core'
      disk(root, 0, 0.4, 0, 0.615, 0.42, coal)
      if (core) {
        for (let i = 0; i < 3; i++) {
          disk(root, 0, 0.63 + 0.26 * i, 0, 0.51, 0.25, light)
          disk(root, 0, 0.75 + 0.26 * i, 0, 0.62, 0.085, steel)
        }
        disk(root, 0, 1.37, 0, 0.49, 0.19, black)
      }
      rotor(root, 0, core ? 1.55 : 0.72, 0, 0.58)
      if (kind === 'flywheel') disk(root, 0, 0.63, 0, 0.62, 0.1, steel)
    } else if (kind === 'switch' || kind === 'pulse') {
      box(root, 0, 0.38, 0, 0.84, 0.35, 1.02, black)
      const pivot = group(root, 0, 0.56, 0)
      controls.push(pivot)
      box(pivot, 0, 0, 0, 0.65, 0.28, 0.95, red)
      box(pivot, 0, 0.15, 0.22, 0.35, 0.02, 0.06, white, 0)
    } else if (kind === 'dial' || kind === 'button') {
      disk(root, 0, 0.38, 0, 0.56, 0.35, steel)
      const cap = group(root, 0, 0.62, 0)
      controls.push(cap)
      disk(cap, 0, 0, 0, 0.465, 0.32, kind === 'dial' ? coal : red)
      if (kind === 'dial') box(cap, 0, 0.17, -0.28, 0.087, 0.03, 0.3, yellow)
    } else if (['lamp', 'led', 'siren', 'sensor'].includes(kind)) {
      disk(root, 0, 0.39, 0, 0.47, 0.35, coal)
      const bulb = mesh(
        root,
        form('bulb', () => new T.SphereGeometry(1, 20, 14)),
        0,
        0.66,
        0,
        light,
      )
      bulb.scale.setScalar(kind === 'led' ? 0.275 : 0.44)
      if (kind === 'siren') disk(root, 0, 0.64, 0, 0.48, 0.1, red)
      if (kind === 'sensor') disk(root, 0, 0.9, 0, 0.37, 0.15, white)
    } else if (kind === 'monitor' || kind === 'display' || kind === 'voltmeter') {
      box(root, 0, 0.45, -0.18, 0.32, 0.56, 0.18, steel)
      const tilt = -0.37
      box(root, 0, 0.94, -0.05, w - 0.13, 0.97, 0.29, coal).rotation.x = tilt
      screen(0, 1.005, 0.102, w - 0.34, 0.67, tilt)
    } else if (kind === 'camera') {
      disk(root, 0, 0.55, 0, 0.19, 0.72, steel)
      box(root, 0, 1.08, 0, 1.03, 0.76, 1.09, white, 0.15)
      const lens = group(root, 0, 1.11, 0.51)
      lens.rotation.x = Math.PI / 2
      disk(lens, 0, 0, 0, 0.34, 0.33, black)
      disk(lens, 0, 0.18, 0, 0.22, 0.052, blue)
    } else if (kind === 'router') {
      box(root, 0, 0.45, 0, 1.21, 0.42, 0.9, white)
      for (let i = -1; i <= 1; i++) disk(root, 0.48 * i, 1, -0.4, 0.048, 1.18, black)
      for (let i = -2; i <= 2; i++) box(root, i * 0.18, 0.44, 0.46, 0.1, 0.07, 0.02, light)
    } else if (kind === 'suit') {
      const suit = 0xf5a635
      const lift = group(root, 0, 0, 0)
      controls.push(lift)
      for (const i of [-1, 1]) {
        box(root, 0.7 * i, 0.45, 0, 0.82, 0.55, 1.6, black)
        box(root, 0.7 * i, 1.22, -0.17, 0.57, 1.28, 0.77, steel)
        disk(lift, 0.7 * i, 1.62, -0.17, 0.22, 1.8, steel)
        box(lift, 0.7 * i, 2.1, -0.17, 0.71, 0.86, 0.91, suit)
        box(lift, 1.43 * i, 2.68, -0.25, 0.56, 0.86, 1.06, suit)
        box(lift, 1.43 * i, 2.24, 0.44, 0.46, 0.61, 1.46, coal)
        box(lift, 1.43 * i, 2.42, 1.05, 0.44, 0.12, 0.36, light)
      }
      box(lift, 0, 2.47, -0.24, 2.1, 1.04, 1.03, coal)
      box(lift, 0, 2.95, -0.11, 1.4, 0.48, 1.14, suit)
      box(lift, 0, 2.54, 0.33, 0.9, 0.19, 0.13, light)
    } else if (kind === 'capacitor') {
      disk(root, 0, 0.7, 0, 0.41, 1.01, blue)
      disk(root, 0, 1.22, 0, 0.4, 0.025, steel)
    } else if (kind === 'resistor') {
      const lead = group(root, 0, 0.54, 0)
      lead.rotation.z = Math.PI / 2
      disk(lead, 0, 0, 0, 0.045, 1.39, steel)
      disk(lead, 0, 0, 0, 0.23, 0.94, white)
      ;[yellow, red, black, gold].forEach((c, i) => disk(lead, 0, -0.32 + 0.19 * i, 0, 0.24, 0.08, c))
    } else {
      box(root, 0, 0.46, 0, 1.03, 0.41, 0.92, kind === 'relay' || kind === 'driver' ? blue : black)
      for (let i = -2; i <= 2; i++)
        for (const a of [-1, 1]) box(root, i * 0.196, 0.31, a * 0.5, 0.11, 0.11, 0.29, steel, 0)
      disk(root, -0.35, 0.67, -0.27, 0.059, 0.02, steel)
      screen(0, 0.673, 0, 0.9, 0.375, -Math.PI / 2)
    }
    for (const output of [false, true])
      catalog[kind][output ? 'outputs' : 'inputs'].forEach((port, i) => {
        const { x, y, z } = pin(kind, output, i)
        disk(root, x, y + 0.013, z, 0.09, 0.09, cableColor(port))
        disk(root, x, y + 0.062, z, 0.05, 0.015, black)
      })
    function update(p: Part, r: Reading | undefined, dt: number) {
      const hot = !!r?.active
      light.color.setHex(
        kind === 'siren'
          ? red
          : kind === 'lamp'
            ? yellow
            : kind === 'core' || kind === 'flyer'
              ? 0x72edff
              : mint,
      )
      light.emissive.copy(light.color)
      light.emissiveIntensity = hot ? 1.42 : 0
      if (!hot) light.color.multiplyScalar(0.32)
      if (show)
        show(
          ['monitor', 'display', 'voltmeter'].includes(kind)
            ? r?.label || 'OFF'
            : catalog[kind].label.toUpperCase(),
        )
      if (controls.length) {
        const head = controls[0]
        if (kind === 'suit') head.position.y = r?.scene?.height ?? 0
        else if (kind === 'dial') head.rotation.y = (0.5 - p.value / 100) * 4.8
        else if (kind === 'button') head.position.y = p.on ? 0.47 : 0.66
        else head.rotation.x = p.on ? 0.36 : -0.36
      }
      const rpm = r?.scene?.rpm ?? r?.out[1] ?? 0
      for (const hub of moving) hub.rotation.y -= Math.sign(rpm) * Math.min(21, Math.abs(rpm) * 0.04) * dt
    }
    return { root, update, clean, articulate, penumbra }
  }
  return {
    model,
    dispose() {
      paints.forEach((m) => m.dispose())
      shapes.forEach((g) => g.dispose())
      shadowPaint.dispose()
      spot.dispose()
    },
  }
}
