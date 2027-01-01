// One small, validated value travels with the player, including across hero swaps: dye + gear * 7 + costume * 42.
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
// Only the lab crew owns these. Other heroes carry the number along and ignore it.
export const costumes = ['Standard', 'Soldier', 'Hazmat', 'Deep diver', 'Salvager', 'Warden'] as const
// These suits have a helmet of their own, so headgear stays in the locker.
export const closed = (costume: number) => costume > 0 && costume !== 4
const looks = dyes.length * headgear.length
export const validLook = (n: number) => Number.isInteger(n) && n >= 0 && n < looks * costumes.length
export const dyeOf = (n: number) => n % dyes.length
export const gearOf = (n: number) => Math.floor(n / dyes.length) % headgear.length
export const costumeOf = (n: number) => Math.floor(n / looks)
export const lookOf = (dye: number, gear: number, costume = 0) => dye + gear * dyes.length + costume * looks
