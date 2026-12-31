import { World, type Root } from './stage'
import { rng } from './net'
export const cream = 0xfff8e7,
  navy = 0x182543,
  coral = 0xef5233
export function skyWorld(w: World, evening = false, water = 0x107f9b, scale = 1) {
  w.sky(evening ? 0xffceb1 : 0xace5f9, 2100 * scale, 180 * scale)
  const r = rng(781)
  const p = w.group()
  p.scale.setScalar(scale)
  const part = w.part.bind(w)
  part(p, water, 0, -2.2, 0, 6500, 4, 6500)
  for (let i = 0; i < 1200; i++) {
    const x = (r() - 0.5) * 3100,
      z = (r() - 0.5) * 3100
    part(p, [0x44bace, 0x2599b6, 0x6ed6d6][i % 3], x, -0.18, z, 1 + r() * 24, 0.08, 0.15 + r() * 0.7)
  }
  for (let i = 0; i < 55; i++) {
    const x = (r() - 0.5) * 2500,
      z = (r() - 0.5) * 2500
    const q = w.group(p, x, 195 + 120 * r(), z)
    for (let j = 0; j < 6; j++)
      part(
        q,
        evening ? 0xffdfbd : 0xfffdf5,
        (r() - 0.5) * 90,
        r() * 12,
        (r() - 0.5) * 50,
        r() * 60 + 30,
        r() * 27 + 6,
        40,
        'orb',
      )
  }
  part(p, 0xfff2ae, -250, 300, -1130, 115, 115, 115, 'orb')
}
export function island(w: World, x: number, z: number, size: number, peak: number, seed: number) {
  const r = rng(seed),
    p = w.group(w.terrain, x, 0, z),
    part = w.part.bind(w)
  part(p, 0x35d8c9, 0, -0.23, 0, size * 1.39, 0.48, size * 1.23, 'tube')
  part(p, 0xffd989, 0, -1.4, 0, size, 4, size, 'tube')
  part(p, 0x7ec86c, 0, 0.2, 0, size * 0.91, 2.4, size * 0.92, 'tube')
  for (let i = 0; i < 7; i++) {
    const a = r() * 6.28,
      rad = r() * 0.26 * size
    part(
      p,
      i % 2 ? 0x378779 : 0x577673,
      Math.cos(a) * rad,
      0,
      Math.sin(a) * rad,
      size * 0.47,
      peak * (r() * 0.7 + 0.55),
      size * 0.46,
      'gem',
    )
  }
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39,
      X = Math.sin(a) * size * 0.38,
      Z = Math.cos(a) * size * 0.38
    part(p, 0x83543f, X, 2.7, Z, 0.45, 3, 0.45)
    part(p, i % 2 ? 0x16755b : 0x38895b, X, 5, Z, 4, 5, 4, 'gem')
  }
}
export function plane(w: World, p: Root, c: number, jet = false, model = 0) {
  const b = w.part.bind(w, p)
  const base = jet ? c : cream
  b(base, 0, 0, 0, 1.2, 1.15, 6.8, 'orb')
  b(navy, 0, 0.47, -1.3, 0.94, 0.7, jet ? 2.5 : 1.45, 'orb')
  b(c, 0, 0.09, 1.75, 0.89, 0.8, 3.7, 'orb')
  b(c, 0, 0.82, 2.7, 0.17, 1.6, 1.18).rotation.x = 0.43
  b(cream, 0, 1.22, 2.91, 0.2, 0.13, 0.91)
  for (const s of [-1, 1]) {
    const wing = jet ? 2.3 + model * 0.22 : 3.36
    b(base, (s * wing) / 2, -0.05, 0.25, wing + 0.33, 0.15, jet ? 1.8 : 1.12).rotation.y =
      -s * (jet ? 0.55 : 0.24)
    b(c, s * (wing - 0.1), 0.02, jet ? 0.99 : 0.64, 0.19, 0.4, 0.95).rotation.z = -s * 0.36
    b(s < 0 ? 0xf04534 : 0x14efd2, s * wing, 0.2, jet ? 0.99 : 0.64, 0.19, 0.12, 0.2)
    b(c, s * 0.72, 0.24, 2.57, 1.75, 0.1, 0.53).rotation.y = -s * 0.32
    b(jet ? navy : c, s * (jet ? 0.38 : 1.6), -0.32, jet ? 1.8 : -0.31, 0.6, 1.52, 0.6, 'tube').rotation.x =
      Math.PI / 2
    b(
      jet ? 0xffbc44 : navy,
      s * (jet ? 0.38 : 1.6),
      -0.32,
      jet ? 2.57 : -1.09,
      0.46,
      0.06,
      0.46,
      'tube',
    ).rotation.x = Math.PI / 2
    if (!jet)
      for (let i = 0; i < 8; i++)
        b(navy, s * (0.56 - Math.pow((i - 3) / 10, 2)), 0.18, -1.5 + i * 0.41, 0.1, 0.18, 0.21)
  }
}
export function hoop(w: World, p: Root, r: number, c: number) {
  w.part(p, c, 0, 0, 0, r * 2, r * 2, 8, 'ring')
  for (const s of [-1, 1]) w.part(p, cream, s * r, 0, 0, r * 0.1, r * 0.32, 1)
}
