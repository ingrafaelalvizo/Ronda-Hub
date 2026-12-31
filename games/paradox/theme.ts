// Colors and names shared by the scene and the interface.
export const suits = [0xff6b3d, 0x2fb4ff, 0xffcb38, 0xa06bff]
export const suitNames = ['Orange', 'Blue', 'Yellow', 'Violet']
// First and second portal of each explorer.
export const portals: [number, number][] = [
  [0x2aa4ff, 0xff8a1c],
  [0x2ff0b0, 0xff4fa6],
  [0xffe04a, 0x9560ff],
  [0xff4538, 0xa8ff3a],
]
export const css = (hex: number) => '#' + hex.toString(16).padStart(6, '0')
export const clockText = (t: number) => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0')
export const emoteFaces = ['👋', '🕺', '🙌', '😂', '🙈', '💖']
