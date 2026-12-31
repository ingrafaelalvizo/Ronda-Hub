import * as T from 'three'
import type { Root, World } from '../common/stage'
import { destination, ports } from './plans'
import { inks } from '../common/net'
import { passengers, trolley } from './passengers'
import { overhead } from './overhead'
import { windshields } from './weather'
import { rows, seatPos, seats, stations, type Walker } from './cabin'
import { batch, white, red, ink, sky, steel, night, gold, label, repaintLabel } from './jet'

const amber = 0xffcf78,
  teal = 0x057781,
  cloth = 0x18476a,
  trim = 0xbcd3e2,
  skin = [0xffbe8e, 0xc18153, 0xffcb9b, 0x9d6346, 0xefab73]
const half = Math.PI / 2
function figure(w: World, p: Root, i: number, seated: boolean, uniform: number) {
  const b = w.part.bind(w)
  const tone = skin[i % skin.length]
  const hair = [0x482d29, 0x172136, 0x644238, 0xe3a252, 0x392323][(i * 3) % 5]
  const shirt = uniform || inks[i % inks.length]
  const base = seated ? -0.32 : 0
  const g = w.group(p, 0, base, 0)
  b(g, shirt, 0, 1.1, 0, 0.421, 0.563, 0.29)
  b(g, shirt, 0, 1.33, 0, 0.497, 0.29, 0.34, 'orb')
  b(g, tone, 0, 1.413, 0, 0.16, 0.19, 0.18)
  b(g, tone, 0, 1.587, -0.024, 0.331, 0.377, 0.324, 'orb')
  b(g, 0x963522, 0, 1.546, -0.18, 0.065, 0.018, 0.023, 'orb')
  b(g, hair, 0, 1.723, 0.011, 0.359, 0.203, 0.36, 'orb')
  b(g, hair, 0, 1.616, 0.098, 0.334, 0.225, 0.157, 'orb')
  if (i % 3 === 1) b(g, hair, 0, 1.639, 0.16, 0.294, 0.227, 0.225, 'gem')
  if (uniform) {
    b(g, white, 0, 1.26, -0.157, 0.185, 0.227, 0.039)
    b(g, red, 0, 1.19, -0.18, 0.061, 0.295, 0.035)
    b(g, gold, 0.124, 1.25, -0.159, 0.096, 0.048, 0.014)
  }
  const legs: Root[] = []
  for (const s of [-1, 1]) {
    b(g, night, 0.069 * s, 1.616, -0.171, 0.034, 0.037, 0.025)
    b(g, shirt, s * 0.225, 1.26, -0.015, 0.113, 0.307, 0.181).rotation.z = s * 0.2
    b(g, tone, s * 0.24, 1.049, seated ? -0.163 : -0.046, 0.109, 0.28, 0.132).rotation.x = seated
      ? 1.19
      : 0.09
    if (seated) {
      b(g, ink, s * 0.109, 0.815, -0.143, 0.194, 0.217, 0.466)
      b(g, ink, s * 0.109, 0.577, -0.333, 0.171, 0.48, 0.169)
    } else {
      const leg = w.group(g, s * 0.099, 0.88, 0)
      b(leg, ink, 0, -0.417, 0, 0.176, 0.839, 0.218)
      b(leg, night, 0, -0.812, -0.043, 0.188, 0.131, 0.293)
      legs.push(leg)
    }
  }
  return legs
}

function instrument(p: Root, x: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 288
  const ctx = canvas.getContext('2d')!
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  const screen = new T.Mesh(new T.PlaneGeometry(0.58, 0.434), new T.MeshBasicMaterial({ map: tex }))
  screen.position.set(x, 0.837, -23.838)
  screen.rotation.x = -0.126
  p.add(screen)
  return (s: any) => {
    const c = ctx
    c.fillStyle = '#041827'
    c.fillRect(0, 0, 384, 288)
    c.font = 'bold 25px monospace'
    c.fillStyle = '#92ffd8'
    c.fillText(s.assist ? 'FD ON' : 'HAND', 11, 27)
    c.fillText('HDG ' + Math.round((360 + ((s.yaw * 57.3) % 360)) % 360), 133, 27)
    c.fillText(s.gear ? 'G DN' : 'G UP', 301, 27)
    if (Math.abs(x) > 0.67) {
      c.save()
      c.beginPath()
      c.arc(193, 144, 103, 0, Math.PI * 2)
      c.clip()
      c.translate(193, 144)
      c.rotate(s.roll)
      c.translate(0, s.pitch * 287)
      c.fillStyle = '#318ccc'
      c.fillRect(-220, -220, 440, 220)
      c.fillStyle = '#9e6545'
      c.fillRect(-220, 0, 440, 220)
      c.fillStyle = 'white'
      c.fillRect(-150, -2, 300, 4)
      for (let i = -10; i < 11; i++) {
        const width = i % 2 ? 56 : 98
        c.fillRect(-width / 2, i * 18, width, 2)
      }
      c.restore()
      c.fillStyle = '#ffd646'
      c.fillRect(130, 142, 47, 6)
      c.fillRect(209, 142, 47, 6)
      c.font = 'bold 29px monospace'
      c.fillText(Math.round(s.v * 1.944) + '', 8, 155)
      c.fillText(s.sensor ? Math.round(s.y * 3.281) + '' : 'ERR', 302, 155)
    } else {
      c.strokeStyle = '#165962'
      c.lineWidth = 2
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.arc(192, 222, 44 + i * 47, Math.PI, 2 * Math.PI)
        c.stroke()
      }
      c.save()
      c.translate(192, 222)
      c.rotate(-s.yaw)
      c.fillStyle = '#e766fa'
      c.fillRect(-2 - s.x * 0.05, -176, 4, 176)
      c.restore()
      c.fillStyle = '#fff557'
      c.fillRect(188, 193, 8, 43)
      c.fillRect(170, 211, 44, 5)
      c.fillStyle = '#d7ffff'
      c.fillText(s.alt ? 'FAR' : ports[destination(s.destination)].code, 173, 71)
      c.fillText(Math.round(s.fuel) + '%', 14, 203)
      c.fillText('N1', 308, 91)
      c.fillText(Math.round(s.thrust * 100) + '%', 302, 122)
    }
    c.fillStyle = '#61eef9'
    c.font = 'bold 21px monospace'
    c.fillText(s.phase.toUpperCase(), 11, 281)
    c.fillText('V/S ' + Math.round(s.vertical * 197), 227, 281)
    tex.needsUpdate = true
  }
}

export function interior(w: World, root: Root) {
  const b = w.part.bind(w)
  const cabin = w.group(root, 0, -0.77, 0)
  const g = w.group(cabin)
  b(g, 0x374e64, 0, -0.076, -1.25, 5.62, 0.153, 39.3)
  b(g, ink, 0, 0.09, -21.56, 5.33, 0.17, 5.4)
  b(g, 0xc3dae2, 0, 2.7, -0.77, 5.5, 0.15, 38.2)
  b(g, white, 0, 2.57, -0.77, 1.24, 0.13, 38.2)
  b(g, white, 0, 1.33, 18.13, 5.42, 2.73, 0.16)
  b(g, teal, 0, 1.31, 18, 2.19, 2.55, 0.17)
  let airlineTitle = 'CLOUDLINE'
  const nameplate = label(cabin, airlineTitle, '#fffaf1', 0, 1.7, 17.899, 1.84, 0.39, Math.PI)
  const strips: Root[] = []
  for (const side of [-1, 1]) {
    const wall = side * 2.72
    b(g, 0x678595, side * 1.14, 0.003, -0.88, 0.68, 0.013, 37)
    for (const off of [-0.316, 0.316]) b(g, 0x99cdcc, side * 1.14 + off, 0.009, -0.88, 0.024, 0.019, 36.8)
    b(g, 0xcddde6, wall, 0.46, -0.87, 0.153, 0.93, 38.13)
    b(g, white, wall, 1.96, -0.87, 0.162, 0.98, 38.13)
    b(g, trim, wall * 0.94, 2.3, -0.87, 0.68, 0.61, 38.13).rotation.z = 0.69 * side
    b(g, 0xd8dfe4, side * 1.96, 2.512, -0.86, 1.05, 0.126, 37.9)
    b(g, trim, side * 0.42, 2.363, -0.86, 0.46, 0.41, 37.9)
    strips.push(b(cabin, 0xffefbd, side * 1.039, 2.543, -0.86, 0.41, 0.033, 37.9))
    // Actual window apertures. The outside terrain and aircraft wings remain in the same moving frame.
    for (let i = 0; i < 38; i++) {
      const z = -19.45 + i
      b(g, 0xe1e7e7, wall, 1.18, z, 0.17, 0.58, 0.59)
      for (const off of [-0.21, 0.21]) {
        b(g, steel, wall, 1.19, z + 0.5 + off, 0.18, 0.54, 0.038)
        b(g, trim, wall, 1.19 + off * 1.24, z + 0.5, 0.21, 0.066, 0.444)
      }
    }
    for (const [i, z] of rows.entries()) {
      b(g, steel, side * 2.01, 1.904, z, 0.22, 0.041, 0.118)
      b(g, amber, side * 2.13, 1.914, z, 0.056, 0.061, 0.083)
      b(g, teal, side * 1.446, 2.505, z, 0.044, 0.135, 0.186)
      if (i % 3 === 0) label(cabin, String(i + 1), 'white', side * 1.418, 2.505, z, 0.16, 0.133, -side * half)
    }
    for (const z of [-17.31, -0.63, 16.6]) {
      b(g, white, wall, 1.122, z, 0.208, 2.25, 1.33)
      b(g, teal, side * 2.51, 1.83, z, 0.286, 0.193, 0.642)
      b(g, steel, side * 2.56, 0.94, z, 0.243, 0.13, 0.663)
      b(g, red, side * 2.43, 0.94, z, 0.108, 0.116, 0.44)
      label(cabin, 'EXIT', 'white', side * 2.356, 1.83, z, 0.56, 0.17, -side * half)
    }
    for (const z of [-19.211, 15.52]) {
      const x = side * (z > 0 ? 2.142 : 1.76),
        width = z > 0 ? 1.011 : 1.78
      b(g, trim, x, 1.12, z, width, 2.24, 0.203)
      b(g, teal, x, 1.64, z, width, 0.14, 0.22)
    }
    b(g, white, side * 1.618, 1.128, -20.215, 2.18, 2.34, 0.114)
    b(g, teal, side * 1.61, 1.287, -20.12, 2.16, 0.61, 0.12)
  }
  for (const [i, z] of rows.entries())
    for (const [j, x] of seats.entries()) {
      const hue = i < 4 ? 0x105060 : i % 4 === 2 ? 0x214f77 : cloth
      b(g, ink, x, 0.27, z, 0.362, 0.45, 0.48)
      b(g, hue, x, 0.455, z - 0.083, 0.543, 0.144, 0.567)
      b(g, hue, x, 0.868, z + 0.163, 0.543, 0.899, 0.173).rotation.x = 0.116
      b(g, teal, x, 1.231, z + 0.198, 0.553, 0.249, 0.195)
      b(g, i < 4 ? amber : 0xb9ebdc, x, 1.237, z + 0.101, 0.318, 0.244, 0.061)
      b(g, night, x, 0.981, z + 0.266, 0.375, 0.239, 0.048)
      b(g, 0x22859c, x, 0.998, z + 0.291, 0.327, 0.174, 0.021)
      b(g, trim, x, 0.711, z + 0.254, 0.375, 0.21, 0.038)
      b(g, steel, x, 0.755, z + 0.283, 0.087, 0.023, 0.012)
      for (const d of [-1, 1]) b(g, steel, x + d * 0.271, 0.68, z - 0.069, 0.055, 0.083, 0.572)
      b(g, i < 4 ? gold : sky, x, 0.548, z - 0.201, 0.506, 0.014, 0.023)
    }
  for (const [i, s] of stations.entries()) {
    if (s.action === 'cockpit') continue
    const { x, z } = s
    if (i >= 5) {
      b(g, 0x057781, x, 0.64, z, 0.5, 1.28, 0.67)
      b(g, ink, x, 1.28, z, 0.55, 0.05, 0.71)
      b(g, white, x, 1.52, z, 0.55, 0.43, 0.76)
      for (const side of [-1, 1]) {
        b(g, red, x + side * 0.28, 1.52, z, 0.03, 0.262, 0.085)
        b(g, red, x + side * 0.28, 1.52, z, 0.03, 0.086, 0.268)
      }
      continue
    }
    b(g, steel, x, 0.65, z, 0.68, 1.3, 0.93)
    b(g, night, x, 1.3, z, 0.69, 0.38, 0.941)
    b(g, sky, x, 1.287, z, 0.708, 0.21, 0.781)
    b(g, white, x, 1.53, z, 0.714, 0.09, 0.98)
    for (let n = 0; n < 4; n++) {
      b(g, trim, x, 0.16 + n * 0.257, z, 0.701, 0.231, 0.91)
      b(g, ink, x, 0.214 + n * 0.257, z, 0.711, 0.051, 0.378)
      b(g, n === i ? red : amber, x, 1.077, z + n * 0.16 - 0.253, 0.73, 0.057, 0.094)
    }
    label(
      cabin,
      s.label.toUpperCase(),
      '#082640',
      x - Math.sign(x) * 0.355,
      1.282,
      z,
      0.75,
      0.149,
      -Math.sign(x) * half,
    )
  }

  // A galley with coffee taps, bottles and the folding lavatory door.
  for (let i = 0; i < 5; i++) {
    b(g, white, -2.017 + i * 0.084, 1.67, 16.47, 0.073, 0.21, 0.073, 'tube')
    b(g, i % 2 ? red : sky, -2.017 + i * 0.084, 1.79, 16.47, 0.059, 0.042, 0.059, 'tube')
  }
  b(g, ink, -1.92, 1.709, 16.92, 0.36, 0.38, 0.31)
  b(g, steel, -1.77, 1.755, 16.92, 0.18, 0.071, 0.11)
  b(g, white, -1.65, 1.624, 16.92, 0.13, 0.152, 0.13, 'tube')
  b(g, teal, 1.682, 1.13, 17.975, 1.09, 2.26, 0.12)
  b(g, 0xe9d8c4, 1.68, 1.076, 17.89, 0.95, 2.118, 0.08)
  b(g, steel, 1.68, 1.076, 17.843, 0.035, 2.1, 0.023)
  b(g, night, 1.361, 1.06, 17.824, 0.18, 0.07, 0.086)
  label(cabin, 'WC', '#ebfff5', 1.66, 1.69, 17.804, 0.5, 0.24, Math.PI, '#0b635b')
  for (let i = 0; i < 18; i++) {
    const z = -17 + i * 1.95
    b(g, teal, 0, 2.507, z, 1.36, 0.075, 0.079)
    b(g, steel, 0, 2.494, z, 1.42, 0.033, 0.046)
    for (const x of [-0.71, 0.71]) {
      b(g, ink, x, 2.161, z, 0.14, 0.033, 0.34)
      b(g, amber, x, 2.139, z, 0.09, 0.018, 0.29)
    }
  }
  // Forward flight deck with windshield posts, overhead bus and twin control columns.
  b(g, ink, 0, 2.49, -22.54, 5.56, 0.26, 5.11)
  b(g, night, 0, 0.61, -24.38, 5.41, 0.986, 0.739)
  b(g, ink, 0, 1.111, -24.271, 5.51, 0.168, 0.734)
  b(g, ink, 0, 0.88, -23.977, 4.26, 0.558, 0.099).rotation.x = -0.126
  b(g, 0x456379, 0, 0.532, -22.86, 0.534, 0.68, 1.68)
  b(g, steel, 0, 0.891, -22.86, 0.512, 0.042, 1.53)
  b(g, ink, 0, 1.789, -24.689, 0.117, 1.52, 0.171).rotation.x = 0.44
  b(g, night, 0, 2.184, -23.97, 5.1, 0.38, 1.1)
  const yokes: Root[] = [],
    throttles: Root[] = []
  for (const side of [-1, 1]) {
    b(g, ink, side * 2.43, 0.652, -22.5, 0.33, 1.32, 4.62)
    b(g, ink, side * 2.54, 1.644, -21.49, 0.24, 1.74, 2.63)
    b(g, ink, side * 1.944, 1.724, -24.44, 0.16, 1.45, 0.22).rotation.x = 0.43
    b(g, cloth, side * 0.802, 0.909, -21.69, 0.74, 1.44, 0.252)
    b(g, ink, side * 0.802, 0.472, -22.01, 0.842, 0.27, 0.814)
    const yoke = w.group(cabin, side * 0.801, 0.861, -23.194)
    const throttle = w.group(cabin, side * 0.095, 0.891, -22.99)
    yokes.push(yoke)
    throttles.push(throttle)
    b(g, night, side * 0.801, 0.591, -23.194, 0.083, 0.594, 0.11)
    b(yoke, ink, 0, 0, 0, 0.414, 0.055, 0.092)
    b(yoke, steel, 0, 0.012, 0.026, 0.142, 0.101, 0.089)
    b(yoke, night, 0, 0.012, 0.062, 0.121, 0.08, 0.041)
    b(yoke, gold, 0, 0.01, 0.09, 0.08, 0.016, 0.008)
    for (const n of [-1, 1]) {
      b(yoke, night, n * 0.19, 0.05, 0, 0.061, 0.192, 0.066)
      b(yoke, red, n * 0.19, 0.15, 0, 0.035, 0.024, 0.036)
    }
    b(throttle, ink, 0, 0.093, 0, 0.072, 0.222, 0.08)
    b(throttle, night, 0, 0.224, 0, 0.143, 0.107, 0.12)
    b(throttle, white, 0, 0.228, 0, 0.151, 0.014, 0.124)
    for (let k = 0; k < 21; k++) {
      b(
        g,
        k % 3 === 1 ? gold : k % 5 ? 0x77cfdf : steel,
        side * (0.131 + k * 0.083),
        1.11,
        -23.893,
        0.043,
        0.044,
        0.047,
      )
      b(g, steel, side * (0.086 + k * 0.079), 2.009, -23.598, 0.059, 0.071, 0.134)
      b(g, k % 3 === 2 ? red : sky, side * (0.086 + k * 0.079), 1.987, -23.693, 0.045, 0.04, 0.067)
    }
  }
  const bins = overhead(w, cabin, g)
  const glass = windshields(w, cabin)
  batch(g)
  const controls = ['beacon', 'wingLights', 'KeyL', 'KeyI', 'sign', 'chime']
  b(cabin, ink, -0.799, 1.802, -23.467, 1.098, 0.142, 0.052)
  const switches = controls.map((key, i) => {
    const x = -0.799 + (i - 2.5) * 0.176
    const block = b(cabin, 0x1a364f, x, 1.797, -23.43, 0.168, 0.103, 0.054)
    block.userData.key = key
    label(
      cabin,
      ['BEACON', 'WINGS', 'CABIN', 'HEAT', 'BELTS', 'CHIME'][i],
      '#f4fff7',
      x,
      1.809,
      -23.4,
      0.142,
      0.045,
      0,
      '#132535',
    )
    const led = b(cabin, 0xb0ffbc, x, 1.767, -23.399, 0.073, 0.009, 0.007, 'box', { glow: 1.8 })
    return { block, led }
  })
  const pick = switches.map((v) => v.block)
  const ray = new T.Raycaster()
  const point = new T.Vector2()
  let pressed = ''
  w.onPointer = (x, y, phase, button) => {
    if (w.canvas.parentElement?.dataset.view === 'cabin') {
      ray.setFromCamera(point.set(x, y), w.camera)
      bins.pointer(ray, x, y, phase, button)
      return
    }
    const deck = w.canvas.parentElement?.dataset.view === 'deck'
    if (!deck || w.id !== w.s.pilot || phase === 'cancel') {
      pressed = ''
      w.canvas.style.cursor = ''
      return
    }
    ray.setFromCamera(point.set(x, y), w.camera)
    const key = ray.intersectObjects(pick, false)[0]?.object.userData.key
    w.canvas.style.cursor = key ? 'pointer' : 'grab'
    if (phase === 'down' && button === 0) pressed = key
    if (phase === 'up') {
      if (pressed && pressed === key) {
        w.audio.play('toggle')
        w.send({ type: 'key', key })
      }
      pressed = ''
    }
  }
  const animate = passengers(w, cabin)
  const carry = trolley(w, cabin)
  const screens = [-1.076, -0.412, 0.412, 1.076].map((x) => instrument(cabin, x))
  const alert = w.group(cabin)
  b(alert, amber, 0, 0, 0, 0.113, 0.113, 0.113, 'gem', { glow: 1.9 })
  b(alert, gold, 0, 0, 0, 0.23, 0.23, 0.6, 'ring').rotation.x = half
  let last = 0
  const people = new Map<string, { root: Root; legs: Root[]; nametag: Root }>()
  return {
    cabin,
    update: (s: any, t: number, cockpit: boolean) => {
      for (const strip of strips) strip.visible = s.lights
      if (!cabin.visible) return
      if (s.airline && s.airline.name !== airlineTitle) {
        airlineTitle = s.airline.name
        repaintLabel(nameplate, airlineTitle.toUpperCase(), '#fffaf1')
      }
      animate(s, t)
      bins.update(s, t)
      carry(s.a, t, s.jobs)
      if (cockpit) glass(s)
      if (cockpit && t - last > 0.08) {
        for (const yoke of yokes) {
          yoke.rotation.z = -s.roll * 1.2
          yoke.rotation.x = s.pitch * 0.95
        }
        for (const throttle of throttles) throttle.rotation.x = 0.41 - s.power * 0.95
        const flags = [s.beacon, s.wingLights, s.lights, s.antiIce, s.sign, s.chimed + 1 > s.elapsed]
        switches.forEach(({ led }, i) => (led.visible = !!flags[i]))
        for (const screen of screens) screen(s)
        last = t
      }
      alert.visible = !!s.request
      const at = seatPos(s.call)
      alert.position.set(at.x, 1.73 + Math.sin(t * 5) * 0.053, at.z)
      for (const [id, actor] of people) {
        actor.root.visible = false
        if (!s.a.some((q: Walker) => id === q.id + '-walk' || id === q.id + '-seat')) {
          actor.root.removeFromParent()
          const tag = actor.nametag as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
          tag.material.map?.dispose()
          tag.material.dispose()
          tag.geometry.dispose()
          people.delete(id)
        }
      }
      for (const q of s.a as Walker[]) {
        if (q.id === w.id) continue
        const flightSeat =
          !q.walk &&
          [s.pilot, ...s.a.map((p: Walker) => p.id).filter((id: string) => id !== s.pilot)].indexOf(q.id) < 2
        const id = q.id + '-' + (q.seat >= 0 || flightSeat ? 'seat' : 'walk')
        let actor = people.get(id)
        if (!actor) {
          const root = w.group(cabin)
          const legs = figure(w, root, q.color, q.seat >= 0 || flightSeat, inks[q.color % inks.length])
          const name = w.props.players.find((p) => p.id === q.id)?.name || 'Crew'
          const nametag = label(
            root,
            name,
            'white',
            0,
            legs.length ? 2.012 : 1.61,
            0,
            0.94,
            0.202,
            0,
            '#123147',
          )
          actor = { root, legs, nametag }
          people.set(id, actor)
        }
        const { root, legs, nametag } = actor
        const observer = s.a.find((p: Walker) => p.id === w.id)
        root.visible = cockpit || !observer || Math.hypot(observer.x - q.x, observer.z - q.z) > 0.42
        root.position.set(flightSeat ? (q.id === s.pilot ? -0.8 : 0.8) : q.x, 0, flightSeat ? -22 : q.z)
        root.rotation.y = q.seat >= 0 || flightSeat ? 0 : q.yaw
        root.rotation.z =
          -q.slide * 0.092 +
          Math.sin(q.steps * 4) * 0.027 +
          (q.stumble ? 0.58 * Math.sin(q.stumble * 2.85) : 0)
        root.rotation.x = q.stumble ? 0.64 * Math.sin(q.stumble * 2.85) : q.braced ? 0.12 : 0
        if (legs.length) {
          legs[0].rotation.x = Math.sin(q.steps * 4) * 0.66
          legs[1].rotation.x = -legs[0].rotation.x
        }
        nametag.quaternion
          .copy(root.getWorldQuaternion(new T.Quaternion()).invert())
          .multiply(w.camera.quaternion)
      }
    },
  }
}
