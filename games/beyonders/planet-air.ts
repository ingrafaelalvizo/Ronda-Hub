// Light, sky and air of every planet while the war is on: low suns, heavy clouds and thick horizons.
import type { PlanetId, V3 } from './data'

export type Air = {
  dir: V3 // toward the sun or moon
  sun: number
  power: number
  hemi: number
  ground: number
  fill: number // strength of the sky light
  top: number // zenith
  horizon: number // also the colour of distant air
  glow: number // light around the sun and along the horizon below it
  near: number
  far: number // metres where the air becomes solid
  cloud: number // lit side of the clouds
  shade: number // dark belly of the clouds
  cover: number // 0..1
  stars: number
  fire: number // colour of distant battles on the clouds
  war: number // how busy the horizon is, 0..1
}
export const airs: Record<PlanetId, Air> = {
  // The last hour of light under a storm front.
  solace: {
    dir: [-0.78, 0.36, 0.42],
    sun: 0xffbe85,
    power: 3.7,
    hemi: 0x8fa3ba,
    ground: 0x4a4636,
    fill: 0.72,
    top: 0x1f2c3f,
    horizon: 0x8d8478,
    glow: 0xffa25c,
    near: 60,
    far: 1250,
    cloud: 0xb79a86,
    shade: 0x232a35,
    cover: 0.66,
    stars: 0,
    fire: 0xff7a3a,
    war: 0.8,
  },
  // Two low suns behind a wall of dust.
  kharat: {
    dir: [0.72, 0.34, 0.5],
    sun: 0xffcf9c,
    power: 4,
    hemi: 0x96a0b4,
    ground: 0x5c4432,
    fill: 0.66,
    top: 0x252f3e,
    horizon: 0xa08262,
    glow: 0xffc07a,
    near: 40,
    far: 1050,
    cloud: 0xb08f70,
    shade: 0x3b3638,
    cover: 0.42,
    stars: 0,
    fire: 0xff6a2a,
    war: 0.7,
  },
  // Cold mist between black trunks, one warm shaft of light.
  veyra: {
    dir: [0.5, 0.5, -0.66],
    sun: 0xffd9a0,
    power: 3.3,
    hemi: 0x6f9a94,
    ground: 0x1f2a1e,
    fill: 0.72,
    top: 0x101d22,
    horizon: 0x4f6c68,
    glow: 0xd9c690,
    near: 8,
    far: 430,
    cloud: 0x6f8580,
    shade: 0x14201f,
    cover: 0.72,
    stars: 0,
    fire: 0xff8a4a,
    war: 0.35,
  },
  // A storm that has not stopped for a thousand years.
  nerith: {
    dir: [-0.5, 0.52, -0.55],
    sun: 0xb9cfe2,
    power: 2.1,
    hemi: 0x6f8799,
    ground: 0x16252e,
    fill: 0.85,
    top: 0x0d151d,
    horizon: 0x475861,
    glow: 0x9db4c2,
    near: 20,
    far: 900,
    cloud: 0x74858e,
    shade: 0x141b22,
    cover: 0.95,
    stars: 0,
    fire: 0xff8a4a,
    war: 0.6,
  },
  // Ash above, fire below.
  morrow: {
    dir: [0.56, 0.36, -0.68],
    sun: 0xffb890,
    power: 3.3,
    hemi: 0x7f8598,
    ground: 0x4a2a20,
    fill: 1.35,
    top: 0x0b0b10,
    horizon: 0x4d3f3e,
    glow: 0xe0602c,
    near: 30,
    far: 950,
    cloud: 0x6b5a58,
    shade: 0x101014,
    cover: 0.8,
    stars: 0,
    fire: 0xff4a18,
    war: 1,
  },
  // The long night. A hard moon, blue ice and warm windows.
  hyoth: {
    dir: [-0.72, 0.4, 0.34],
    sun: 0xbfd4f2,
    power: 2.5,
    hemi: 0x6d8cb8,
    ground: 0x35485e,
    fill: 0.62,
    top: 0x060b18,
    horizon: 0x3d5671,
    glow: 0x8fb4d8,
    near: 30,
    far: 1000,
    cloud: 0x5f7690,
    shade: 0x0e1625,
    cover: 0.46,
    stars: 0.9,
    fire: 0xff9a5a,
    war: 0.55,
  },
}
