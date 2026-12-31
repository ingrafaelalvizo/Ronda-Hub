// Colors and light of each landscape.
import type { SkyLook } from '../common/render'
import type { Theme } from './track'

export type Palette = {
  sky: SkyLook & { top: number; horizon: number; ground: number }
  sun: [number, number, number]
  light: number
  power: number
  hemi: [number, number, number] // sky, ground, strength
  fog: [number, number]
  grass: [number, number, number] // low, high, dry
  rock: [number, number]
  sand: number
  snow: number // height where snow begins, 99 for none
  sea: [number, number] // shallow, deep
  track: number[] // plastic colors of the pieces
  rail: [number, number]
  pillar: number
  tuft: [number, number]
  flower: number[]
  exposure: number
}
export const palettes: Record<Theme, Palette> = {
  meadow: {
    sky: {
      top: 0x3b8fe6,
      horizon: 0xd4edfb,
      ground: 0x7fa35c,
      sun: 0xfff0c4,
      clouds: 0.62,
      glow: 0.8,
      haze: 0.5,
    },
    sun: [-0.55, 0.62, 0.42],
    light: 0xfff0d2,
    power: 3.3,
    hemi: [0xe4f3ff, 0x8fae62, 1],
    fog: [190, 980],
    grass: [0x6fb53f, 0x8fcb52, 0xb6c65a],
    rock: [0xb3a68e, 0x8e8371],
    sand: 0xecd9a0,
    snow: 99,
    sea: [0x63d6cf, 0x1f86b8],
    track: [0xf7702e, 0xfbeed2, 0x25a7a0],
    rail: [0xfdf6e6, 0xf0452c],
    pillar: 0xfbeed2,
    tuft: [0x5da536, 0xa4d962],
    flower: [0xffffff, 0xffd23f, 0xff7eb0, 0x7a7dff],
    exposure: 1,
  },
  canyon: {
    sky: {
      top: 0x3f97d0,
      horizon: 0xffe2bd,
      ground: 0xb06a42,
      sun: 0xffdca0,
      clouds: 0.3,
      glow: 1,
      haze: 0.42,
    },
    sun: [0.62, 0.52, 0.34],
    light: 0xffe2b4,
    power: 3.5,
    hemi: [0xffeed8, 0xc27a4c, 0.95],
    fog: [180, 900],
    grass: [0xe0a05a, 0xd98a4c, 0xe9bd78],
    rock: [0xc96a3e, 0x9d4a30],
    sand: 0xf0c98c,
    snow: 99,
    sea: [0x58c8c4, 0x1d7f9d],
    track: [0x23a6b8, 0xfdf0d4, 0xf2b233],
    rail: [0xfdf6e6, 0x1f8fa3],
    pillar: 0xfdf0d4,
    tuft: [0xa9a548, 0xd8c768],
    flower: [0xffc23f, 0xff6a3d],
    exposure: 0.98,
  },
  alpine: {
    sky: {
      top: 0x2c74cf,
      horizon: 0xe3f1fc,
      ground: 0xc7d8e6,
      sun: 0xfff6dc,
      clouds: 0.5,
      glow: 0.7,
      haze: 0.5,
    },
    sun: [-0.5, 0.5, -0.5],
    light: 0xfff2dc,
    power: 3,
    hemi: [0xe2f0ff, 0xb4c4d6, 1.05],
    fog: [170, 860],
    grass: [0xeaf2f8, 0xf9fcff, 0xcddce6],
    rock: [0x8c97a6, 0x69758a],
    sand: 0xc3d3dc,
    snow: -9,
    sea: [0x9fe0ee, 0x2d7fae],
    track: [0xe23d3d, 0xf7f9fb, 0x2f6fe0],
    rail: [0xf7f9fb, 0xe23d3d],
    pillar: 0xf7f9fb,
    tuft: [0x9db8a4, 0xe3efee],
    flower: [0xbfe3ff, 0xffffff],
    exposure: 0.92,
  },
  coast: {
    sky: {
      top: 0x1f8be0,
      horizon: 0xd9f5f7,
      ground: 0x6fc3c0,
      sun: 0xfff3cf,
      clouds: 0.5,
      glow: 0.9,
      haze: 0.48,
    },
    sun: [0.5, 0.66, -0.4],
    light: 0xfff3d8,
    power: 3.4,
    hemi: [0xe2f6ff, 0xc9c08a, 1],
    fog: [200, 1000],
    grass: [0x86c65a, 0xa8d768, 0xd7cf7c],
    rock: [0xcfc2a8, 0xa79a84],
    sand: 0xf7e4b4,
    snow: 99,
    sea: [0x5fe3d8, 0x128bbf],
    track: [0xffc52e, 0xfdf6e6, 0xf25f7c],
    rail: [0xfdf6e6, 0x2b8fe0],
    pillar: 0xfdf6e6,
    tuft: [0x7dbb4d, 0xc3dc7a],
    flower: [0xff7eb0, 0xffffff, 0xffb13f],
    exposure: 0.97,
  },
  autumn: {
    sky: {
      top: 0x5a93cf,
      horizon: 0xffecd0,
      ground: 0xb58a4e,
      sun: 0xffe0a8,
      clouds: 0.55,
      glow: 1,
      haze: 0.42,
    },
    sun: [-0.66, 0.42, -0.3],
    light: 0xffdfb0,
    power: 3.4,
    hemi: [0xffeedb, 0xb08a52, 0.95],
    fog: [160, 860],
    grass: [0x9ba04a, 0xc6ac54, 0xd08a48],
    rock: [0xa8947c, 0x857361],
    sand: 0xe3c58c,
    snow: 99,
    sea: [0x6cc4bd, 0x2b7f9c],
    track: [0x2f9e6e, 0xfdf0d8, 0xe2582c],
    rail: [0xfdf6e6, 0xe2582c],
    pillar: 0xfdf0d8,
    tuft: [0x8f9a3e, 0xdcb95a],
    flower: [0xffd23f, 0xf06a3a],
    exposure: 1,
  },
}
// Colors that players recognise themselves by.
export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0')
