// One small, validated value travels with the player, including across hero swaps.
export const dyes = [
  ['Original', 0],
  ['Solar', 0xf79523],
  ['Coral', 0xd94555],
  ['Lagoon', 0x15bab3],
  ['Cobalt', 0x466be6],
  ['Orchid', 0xad62dc],
  ['Frost', 0xdce8f0],
] as const
export const headgear = ['None', 'Comms', 'Visor', 'Flight cap', 'Beanie', 'Ranger'] as const
export const validLook = (n: number) => Number.isInteger(n) && n >= 0 && n < dyes.length * headgear.length
export const dyeOf = (n: number) => n % dyes.length
export const gearOf = (n: number) => Math.floor(n / dyes.length)
