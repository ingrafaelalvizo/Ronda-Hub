export const baseline = { sensitivity: 100, ads: 100, fov: 76, invert: false, killcam: true }
export type Look = typeof baseline
export const key = 'ronda:distrito:look'
export const ranges = [
  ['sensitivity', 'Mouse sensitivity', 20, 250],
  ['ads', 'Aim sensitivity', 20, 160],
  ['fov', 'Field of view', 65, 100],
] as const

export function readLook(): Look {
  const out = { ...baseline }
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    for (const [name, , min, max] of ranges) {
      const v = saved?.[name]
      if (Number.isFinite(v)) out[name] = Math.min(max, Math.max(min, Math.round(v)))
    }
    out.invert = saved?.invert === true
    out.killcam = saved?.killcam !== false
  } catch {
    /* Storage may be disabled. Keep the defaults. */
  }
  return out
}

// Preserve a turn's physical mouse distance as the player sprints or changes
// base field of view. Scoped aim scales with the weapon's optical zoom.
export function lookSpeed(look: Look, aim: number, zoom: number) {
  const magnification = 1 - (aim * zoom) / 76
  return ((0.0025 * look.sensitivity) / 100) * magnification * (1 + aim * (look.ads / 100 - 1))
}

// Pitch, lateral displacement and return rate. Never query the target or
// compensate for the shooter's input. SMG pulls in bursts, Slate settles slowly.
export function recoil(kit: number, serial: number, heat: number, ads: boolean) {
  const scale = ads ? 0.72 : 1
  const pitch = [0.006 + 0.006 * heat, 0.032, 0.022, 0.0036 + 0.002 * heat][kit]
  const yaw = [
    0.001 + 0.003 * heat * Math.sin(serial * 1.7),
    serial % 2 ? -0.006 : 0.006,
    0.0025,
    (serial % 6 < 3 ? 1 : -1) * (0.0026 + 0.003 * heat),
  ][kit]
  return { pitch: pitch * scale, yaw: yaw * scale, recovery: [0.13, 0.1, 0.08, 0.19][kit] }
}
