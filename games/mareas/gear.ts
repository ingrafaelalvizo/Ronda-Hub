// Cosmetics. `need` is the number of pearls that unlocks an item.
export type Skin = {
  name: string
  need: number
  a: number
  b: number
  pattern: 'plain' | 'stripe' | 'dots' | 'swirl' | 'half'
  metal?: number
  glow?: number
}
export const skins: Skin[] = [
  { name: 'Classic', need: 0, a: 0xfffaf0, b: 0xfffaf0, pattern: 'plain' },
  { name: 'Beach ball', need: 0, a: 0xfff8ec, b: 0xff5d4d, pattern: 'stripe' },
  { name: 'Ladybug', need: 0, a: 0xe23b32, b: 0x1d1a22, pattern: 'dots' },
  { name: 'Lagoon', need: 1, a: 0x1fb7b9, b: 0xf5ffe8, pattern: 'swirl' },
  { name: 'Buoy', need: 3, a: 0xff7a2e, b: 0xffffff, pattern: 'half' },
  { name: 'Watermelon', need: 5, a: 0x3f9d4b, b: 0x1f5c33, pattern: 'stripe' },
  { name: 'Moonstone', need: 8, a: 0xa9c4ff, b: 0x6a78d8, pattern: 'swirl', glow: 0.5 },
  { name: 'Pearl', need: 12, a: 0xfff1f4, b: 0xe9dcff, pattern: 'swirl', metal: 0.35 },
  { name: 'Gold', need: 18, a: 0xffc44a, b: 0xffc44a, pattern: 'plain', metal: 1 },
]
export const trails = [
  { name: 'None', need: 0, color: 0xffffff },
  { name: 'Sea foam', need: 0, color: 0xdffcff },
  { name: 'Coral', need: 1, color: 0xff7d6b },
  { name: 'Sunbeam', need: 4, color: 0xffd257 },
  { name: 'Neon tide', need: 7, color: 0x4dffe1 },
  { name: 'Star dust', need: 10, color: 0xc79bff },
]
export const hats = [
  { name: 'None', need: 0 },
  { name: 'Sun visor', need: 0 },
  { name: 'Sailor cap', need: 0 },
  { name: 'Captain', need: 2 },
  { name: 'Propeller', need: 5 },
  { name: 'Party cone', need: 7 },
  { name: 'Traffic cone', need: 9 },
  { name: 'Crown', need: 14 },
]
export type Look = [skin: number, trail: number, hat: number]
export const powers = {
  magnet: { name: 'Magnet', text: 'The cup pulls your next shot in', color: 0xff5a5f },
  brake: { name: 'Sticky ball', text: 'Press while rolling to stop dead', color: 0x59d98c },
  giant: { name: 'Giant ball', text: 'Next shot bulldozes everyone', color: 0xffb02e },
  swap: { name: 'Swap', text: 'Trade places with the ball nearest the cup', color: 0xa77bff },
  gust: { name: 'Gust', text: 'Blow nearby balls away', color: 0x5cc8ff },
} as const
export type Power = keyof typeof powers
export const kinds = Object.keys(powers) as Power[]
export const emotes = ['👋', '👏', '😂', '😱', '😭', '🔥', '🦀', '💤']
export const pearls = (mask: number) => {
  let n = 0
  for (let i = 0; i < 27; i++) if (mask & (1 << i)) n++
  return n
}
export function wear(want: unknown[], mask: number): Look {
  const have = pearls(mask)
  return [skins, trails, hats].map((list, i) => {
    const n = Number(want[i])
    return Number.isInteger(n) && n >= 0 && n < list.length && list[n].need <= have ? n : 0
  }) as Look
}
// Holes played for each round length
const routes: Record<string, number[]> = {
  3: [0, 3, 8],
  6: [0, 2, 3, 5, 7, 8],
  9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
}
export const route = (course: unknown, count: unknown) => {
  const base = course === 'lighthouse' ? 9 : course === 'garden' ? 18 : 0
  return (routes[String(count)] ?? routes[3]).map((h) => h + base)
}
export const verdict = (shots: number, par: number, sunk: boolean) =>
  !sunk
    ? 'Out of shots'
    : shots === 1
      ? 'Hole in one!'
      : ({ '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' }[
          shots - par
        ] ?? '+' + (shots - par))
