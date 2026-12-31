import * as T from 'three'
import type { Root, World } from '../common/stage'
import { seatPos, occupied, rows, seats, sector, type Job, type Walker } from './cabin'
import { lunch, juice } from './galley'
import { batch, ink, white, night, red, gold, sky, steel } from './jet'

const skin = [0xf5ba85, 0xb66e4a, 0xffcea4, 0x89503d, 0xe99869]
const fabric = [0x1ca99f, 0xff9950, 0xd94b53, 0xf2b536, 0x366391, 0x6e529b, 0xff8c96, 0x448076]
const hair = [0x462b26, 0x151d2a, 0x724134, 0xe39547, 0x352023, 0xb7b8a8]

// Animate local rigs and upload their transforms together. The plane moves once, above the instances.
export function passengers(w: World, cabin: Root) {
  const b = w.part.bind(w)
  const rig = new T.Group()
  const actors: {
    i: number
    p: Root
    head: Root
    eyes: Root[]
    brows: Root[]
    mouth: Root
    hands: Root[]
    snack: Root | null
    belt: Root
  }[] = []
  for (let i = 0; i < rows.length * seats.length; i++) {
    if (!occupied(i)) continue
    const at = seatPos(i)
    const p = w.group(rig, at.x, 0.52, at.z - 0.084)
    const tone = skin[(i + Math.floor(i / 7)) % skin.length]
    const shirt = fabric[(i * 5 + 3) % fabric.length]
    const locks = hair[i % hair.length]
    const head = w.group(p, 0, 0.596, -0.033)
    b(p, shirt, 0, 0.22, 0, 0.408, 0.445, 0.283)
    b(p, shirt, 0, 0.424, 0, 0.466, 0.237, 0.32, 'orb')
    b(p, tone, 0, 0.483, -0.016, 0.156, 0.21, 0.15, 'tube')
    b(p, i % 3 ? white : sky, 0, 0.336, -0.145, 0.39, 0.044, 0.018)
    if (i % 2 === 0) b(p, i % 3 ? white : sky, 0, 0.223, -0.146, 0.39, 0.032, 0.017)
    b(head, tone, 0, 0.123, -0.006, 0.354, 0.413, 0.328, 'orb')
    b(head, locks, 0, 0.266, 0.022, 0.372, 0.208, 0.375, 'orb')
    b(head, locks, 0, 0.156, 0.092, 0.36, 0.299, 0.193, 'orb')
    b(head, locks, -0.077, 0.217, -0.128, 0.213, 0.092, 0.101, 'orb').rotation.z = 0.34
    b(head, tone, 0, 0.09, -0.166, 0.052, 0.055, 0.063, 'orb')
    const eyes: Root[] = []
    const brows: Root[] = []
    const hands: Root[] = []
    const belt = b(p, 0x21384b, 0, 0.073, -0.16, 0.38, 0.066, 0.05)
    b(belt, steel, 0, 0, -0.55, 0.27, 0.83, 0.24)
    for (const side of [-1, 1]) {
      b(head, tone, side * 0.167, 0.092, 0, 0.062, 0.094, 0.078, 'orb')
      const eye = b(head, night, side * 0.071, 0.136, -0.158, 0.034, 0.048, 0.024, 'orb')
      eyes.push(eye)
      brows.push(b(head, locks, side * 0.073, 0.18, -0.149, 0.056, 0.013, 0.026))
      b(head, 0xe18972, side * 0.108, 0.077, -0.132, 0.046, 0.022, 0.026, 'orb')
      b(p, ink, side * 0.103, 0.044, -0.148, 0.194, 0.14, 0.43)
      b(p, ink, side * 0.103, -0.172, -0.32, 0.162, 0.43, 0.148)
      b(p, night, side * 0.103, -0.411, -0.36, 0.168, 0.124, 0.245)
      const arm = w.group(p, side * 0.214, 0.411, -0.025)
      b(arm, shirt, 0, -0.104, 0, 0.112, 0.217, 0.158)
      b(arm, tone, 0, -0.226, -0.093, 0.101, 0.115, 0.278).rotation.x = 0.21
      b(arm, tone, 0, -0.191, -0.24, 0.108, 0.109, 0.108, 'orb')
      hands.push(arm)
    }
    const mouth = b(head, 0x722d30, 0, 0.036, -0.156, 0.075, 0.018, 0.026, 'orb')
    if (i % 5 === 1) {
      b(head, shirt, 0, 0.332, 0.02, 0.394, 0.186, 0.392, 'orb')
      b(head, gold, 0, 0.302, -0.2, 0.35, 0.024, 0.136)
    } else if (i % 5 === 0) {
      b(head, locks, 0.081, 0.341, 0.086, 0.204, 0.212, 0.212, 'orb')
    } else if (i % 5 === 3) {
      for (const side of [-1, 1]) {
        b(head, ink, side * 0.185, 0.135, 0.012, 0.073, 0.161, 0.121, 'orb')
        b(head, gold, side * 0.21, 0.135, 0.012, 0.03, 0.077, 0.08, 'orb')
        b(head, ink, side * 0.18, 0.219, 0.017, 0.026, 0.178, 0.042)
      }
      b(head, ink, 0, 0.329, 0.017, 0.366, 0.048, 0.042)
    }
    const snack = i % 4 === 3 ? b(hands[0], 0xfff5d6, 0, -0.124, -0.258, 0.087, 0.135, 0.087, 'tube') : null
    if (snack) b(snack, 0xb95331, 0, 0.02, 0, 1.03, 0.39, 1.03, 'tube')
    actors.push({ i, p, head, eyes, brows, mouth, hands, snack, belt })
  }
  const groups = new Map<T.BufferGeometry, T.Mesh[]>()
  rig.traverse((item) => {
    if (!(item instanceof T.Mesh)) return
    item.updateMatrix()
    item.matrixAutoUpdate = false
    const list = groups.get(item.geometry) ?? []
    list.push(item)
    groups.set(item.geometry, list)
  })
  const buffers = [...groups.entries()].map(([geo, list]) => {
    const m = new T.InstancedMesh(geo, new T.MeshLambertMaterial(), list.length)
    list.forEach((v, i) => m.setColorAt(i, (v.material as T.MeshStandardMaterial).color))
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.frustumCulled = false
    cabin.add(m)
    return { m, list }
  })
  const cat = w.group(cabin)
  for (const side of [-1, 1]) {
    b(cat, 0xd56d27, side * 0.098, 0.355, 0, 0.135, 0.18, 0.114, 'cone')
    b(cat, night, side * 0.055, 0.255, -0.125, 0.035, 0.046, 0.03, 'orb')
    b(cat, white, side * 0.045, 0.213, -0.118, 0.092, 0.062, 0.052, 'orb')
    b(cat, white, side * 0.072, 0.06, 0.065, 0.085, 0.114, 0.112, 'orb')
  }
  b(cat, 0xf79636, 0, 0.151, 0.115, 0.259, 0.252, 0.34, 'orb')
  b(cat, 0xf79636, 0, 0.252, 0, 0.281, 0.251, 0.25, 'orb')
  b(cat, red, 0, 0.193, 0.055, 0.235, 0.055, 0.226, 'tube')
  b(cat, 0xd56d27, 0.088, 0.271, 0.25, 0.054, 0.36, 0.054, 'tube').rotation.z = -0.34
  batch(cat)
  const baby = w.group(cabin)
  b(baby, 0xffdbd0, 0, 0, 0, 0.302, 0.37, 0.262, 'orb')
  b(baby, 0xf9b678, 0, 0.123, -0.063, 0.213, 0.207, 0.195, 'orb')
  b(baby, 0xff6b72, 0, 0.199, -0.032, 0.217, 0.106, 0.189, 'orb')
  b(baby, 0x712324, 0, 0.082, -0.156, 0.057, 0.059, 0.03, 'orb')
  for (const side of [-1, 1])
    b(baby, night, side * 0.038, 0.137, -0.151, 0.041, 0.012, 0.023).rotation.z = -side * 0.34
  batch(baby)
  const spill = w.group(cabin)
  b(spill, 0xa75835, 0, 0, 0, 0.42, 0.024, 0.55, 'orb')
  b(spill, white, 0.075, 0.06, 0.12, 0.12, 0.17, 0.12, 'tube').rotation.x = 1.57
  let prev = -1,
    catSeat = -1
  return (s: any, time: number) => {
    const t = w.props.reducedMotion ? 0 : time
    const jobs: Job[] = s.jobs
    cat.visible = baby.visible = spill.visible = false
    for (const job of jobs) {
      const { x, z } = seatPos(job.seat)
      if (job.kind === 6) {
        const ax = x < 0 ? -1.15 : 1.15
        if (catSeat < 0 || Math.abs(cat.position.z - z) > 5) cat.position.set(ax, 0, z)
        catSeat = job.seat
        cat.visible = true
        cat.position.z += (z - cat.position.z) * 0.13
        cat.position.y = 0.032 + 0.052 * Math.abs(Math.sin(t * 6))
        cat.position.x = ax + 0.09 * Math.sin(t * 2)
        cat.rotation.y = Math.PI + Math.sin(t * 5) * 0.21
      }
      if (job.kind === 2) {
        baby.visible = true
        baby.position.set(x, 0.789 + 0.019 * Math.sin(t * 7), z - 0.39)
        baby.rotation.z = 0.39 * Math.sin(t * 5.5)
      }
      if (job.kind === 3) {
        spill.visible = true
        spill.position.set(x < 0 ? -1.15 : 1.15, 0.022, z)
      }
    }
    if (!cat.visible) catSeat = -1
    if (time - prev < 1 / 32) return
    prev = time
    for (const actor of actors) {
      const { i, p, head, eyes, brows, mouth, hands, snack, belt } = actor
      const c = t + i * 3.456
      const job = jobs.find((j) => j.seat === i)
      const anxious = !!job || !!s.fire || s.bump !== 0 || Math.abs(s.roll) > 0.44
      const sleep = !anxious && i % 4 === 1 && !s.landed
      const eat = snack && !anxious && Math.sin(c * 1.98) > 0.51
      const wave = !!job || s.landed
      const glance = p.position.x < 0 ? -1 : 1
      p.position.y = 0.526 + Math.sin(c * 2.18) * 0.009
      p.rotation.z = s.roll * 0.15 + s.bump * 0.076 + (anxious ? 0.023 * Math.sin(c * 14) : 0)
      p.rotation.x = sleep ? 0.094 : Math.sin(c * 1.43) * 0.017
      head.rotation.y = job ? 0.56 * glance : Math.sin(c * 0.84) * 0.18
      head.rotation.x = sleep ? -0.4 : eat ? 0.18 : Math.sin(c * 1.73) * 0.063
      head.rotation.z = sleep ? -0.33 : Math.cos(c) * 0.055
      belt.scale.x = s.belts & (1 << sector(p.position.z)) ? 0.39 : 0.001
      belt.updateMatrix()
      mouth.scale.y = anxious ? 0.063 : eat ? 0.035 : sleep ? 0.028 : 0.014
      mouth.updateMatrix()
      for (let n = 0; n < 2; n++) {
        eyes[n].scale.y = sleep || c % 4.3 < 0.133 ? 0.008 : anxious ? 0.067 : 0.043
        brows[n].rotation.z = (anxious ? 0.41 : -0.07) * (2 * n - 1)
        eyes[n].updateMatrix()
        brows[n].updateMatrix()
        const active = wave && (s.landed || n === 1)
        hands[n].rotation.x = active ? 2.16 + 0.19 * Math.sin(t * 8) : eat && !n ? 1.28 : 0.09
        hands[n].rotation.z = active ? (2 * n - 1) * (0.44 + 0.29 * Math.sin(c * 7)) : 0
      }
    }
    rig.updateMatrixWorld(true)
    for (const { list, m } of buffers) {
      for (let i = 0; i < list.length; i++) m.setMatrixAt(i, list[i].matrixWorld)
      m.instanceMatrix.needsUpdate = true
    }
  }
}

export function trolley(w: World, cabin: Root) {
  const b = w.part.bind(w)
  const grips = w.group(cabin)
  const left = w.group(grips),
    right = w.group(grips)
  for (const side of [-1, 1]) {
    const hand = side < 0 ? left : right
    b(hand, ink, side * 0.245, -0.153, 0.302, 0.108, 0.113, 0.58).rotation.x = 0.46
    b(hand, sky, side * 0.245, -0.046, 0.09, 0.112, 0.119, 0.045).rotation.x = 0.46
    b(hand, skin[1], side * 0.221, -0.014, -0.021, 0.102, 0.078, 0.156).rotation.x = 0.28
    b(hand, skin[1], side * 0.197, 0.03, 0.011, 0.091, 0.038, 0.051)
    batch(hand)
  }
  const pouring = w.group(grips)
  b(pouring, ink, -0.347, 0.24, 0.2, 0.11, 0.117, 0.82).rotation.set(0.57, -0.42, 0, 'YXZ')
  b(pouring, sky, -0.224, 0.433, -0.079, 0.115, 0.123, 0.045).rotation.set(0.57, -0.42, 0, 'YXZ')
  b(pouring, skin[1], -0.173, 0.462, -0.144, 0.13, 0.1, 0.114).rotation.z = -0.39
  b(pouring, skin[1], -0.142, 0.444, -0.095, 0.079, 0.036, 0.044).rotation.z = -0.39
  batch(pouring)
  const carts = Array.from({ length: 8 }, () => {
    const group = w.group(cabin)
    const trolley = w.group(group)
    const tray = w.group(group)
    const plate = w.group(tray)
    const cup = w.group(tray)
    b(trolley, steel, 0, 0.54, 0, 0.423, 0.836, 0.596)
    b(trolley, ink, 0, 0.91, 0, 0.442, 0.14, 0.625)
    for (let i = 0; i < 4; i++) {
      b(trolley, i % 2 ? sky : 0x057781, 0, 0.24 + i * 0.172, 0.296, 0.38, 0.147, 0.029)
      b(trolley, white, 0, 0.28 + i * 0.172, 0.32, 0.173, 0.03, 0.026)
    }
    for (const side of [-1, 1]) {
      b(trolley, steel, side * 0.154, 0.92, 0.303, 0.033, 0.037, 0.352)
      b(trolley, night, side * 0.169, 0.089, 0, 0.131, 0.164, 0.487)
    }
    b(trolley, red, 0, 0.922, 0.461, 0.344, 0.055, 0.05)
    b(tray, 0x18324b, 0, 0.995, 0, 0.435, 0.043, 0.445)
    b(plate, white, 0, 1.023, -0.046, 0.237, 0.03, 0.237, 'tube')
    b(plate, gold, 0, 1.066, -0.046, 0.181, 0.074, 0.116, 'orb')
    for (let i = 0; i < 3; i++)
      b(plate, i % 2 ? 0x42a157 : 0xdb5630, (i - 1) * 0.053, 1.077, -0.11, 0.044, 0.046, 0.046, 'orb')
    const liquid = b(cup, 0xfc8e18, 0, 1.06, -0.04, 0.132, 0.04, 0.132, 'tube')
    b(cup, 0xb9ebff, 0, 1.129, -0.04, 0.139, 0.182, 0.139, 'tube', { opacity: 0.39 })
    const flow = b(cup, gold, -0.021, 1.266, -0.04, 0.017, 0.28, 0.017, 'tube')
    const pitcher = w.group(cup, -0.023, 1.374, -0.04)
    b(pitcher, white, 0, 0.032, 0, 0.038, 0.075, 0.038, 'tube')
    b(pitcher, 0xea7622, 0, 0.113, 0, 0.104, 0.154, 0.104, 'tube')
    b(pitcher, white, 0, 0.108, 0, 0.107, 0.06, 0.107, 'tube')
    pitcher.rotation.z = 1.06
    batch(pitcher)
    const steam = [0, 1, 2].map((i) =>
      b(tray, white, (i - 1) * 0.042, 1.14, -0.057, 0.018, 0.075, 0.019, 'orb', { opacity: 0.45 }),
    )
    b(cup, white, 0, 1.03, -0.04, 0.142, 0.03, 0.142, 'tube')
    b(cup, white, 0, 1.216, -0.04, 0.135, 0.135, 0.5, 'ring').rotation.x = Math.PI / 2
    b(cup, red, 0.026, 1.154, -0.079, 0.012, 0.22, 0.012, 'tube').rotation.z = 0.17
    const drinks = w.group(tray)
    for (const side of [-1, 1]) {
      b(drinks, side > 0 ? 0xd4fff9 : 0xffd39c, side * 0.131, 1.084, 0.096, 0.093, 0.146, 0.093, 'tube')
      b(drinks, side > 0 ? sky : 0x993d28, side * 0.131, 1.155, 0.096, 0.084, 0.012, 0.084, 'tube')
    }
    batch(trolley)
    batch(plate)
    batch(drinks)
    return { group, trolley, tray, plate, cup, liquid, drinks, flow, pitcher, steam }
  })
  return (crew: Walker[], time: number, jobs: Job[]) => {
    grips.visible = false
    for (let i = 0; i < carts.length; i++) {
      const q = crew[i]
      const { group, trolley, tray, plate, cup, liquid, drinks, flow, pitcher, steam } = carts[i]
      const handlingBag = q && jobs.some((j) => j.holder === q.id)
      group.visible = !!q && q.walk && (q.carrying || !!q.making) && q.seat < 0 && (!handlingBag || q.cart)
      if (!group.visible) continue
      tray.visible = !handlingBag
      trolley.visible = q.cart
      const active = q.making || q.dish
      cup.visible = active === juice
      drinks.visible = active === 0
      plate.visible = active === lunch || !active
      const fill = 0.02 + (q.making ? q.meter : 0.78) * 0.16
      liquid.scale.y = fill
      liquid.position.y = 1.044 + fill / 2
      flow.visible = pitcher.visible = q.making === juice
      flow.scale.y = 0.34 - fill
      flow.position.y = 1.044 + fill + flow.scale.y / 2
      steam.forEach((v, n) => {
        v.visible = q.making === lunch && q.meter > 0.19
        const a = w.props.reducedMotion ? 0.5 : (time * 1.52 + n * 0.31) % 1
        v.position.y = 1.13 + 0.161 * a
        v.scale.y = 0.052 * Math.sin(a * Math.PI)
        v.rotation.z = Math.sin(a * 6) * 0.29
      })
      tray.position.y = q.making ? 0.13 : q.cart ? 0 : 0.17
      const aisle = q.cart && q.z > -16 && q.z < 15 && Math.abs(q.z + 0.65) > 1.1
      const yaw = aisle ? (Math.cos(q.yaw) < 0 ? Math.PI : 0) : q.yaw
      group.position.set(
        aisle ? Math.sign(q.x) * 1.15 : q.x - Math.sin(yaw) * 0.69,
        Math.sin(q.steps * 4) * 0.015,
        Math.min(17.65, q.z - Math.cos(yaw) * (q.cart ? 0.86 : 0.69)),
      )
      group.rotation.y = yaw
      tray.rotation.z = q.slide * 0.063
      tray.position.z = 0.02 * Math.sin(time * 2.5)
      if (q.id === w.id && !handlingBag) {
        const handle = q.cart && !q.making
        grips.visible = true
        left.visible = q.making !== juice
        pouring.visible = !left.visible
        grips.rotation.y = yaw
        grips.scale.x = handle ? 0.64 : 1
        grips.position.copy(group.position)
        grips.translateY(handle ? 0.92 : tray.position.y + 0.968)
        grips.translateZ(handle ? 0.45 : tray.position.z + 0.123)
      }
    }
  }
}
