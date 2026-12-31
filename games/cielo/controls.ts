import { clamp } from '../common/net'

export const ranges = {
  sensitivity: ['Mouse sensitivity', 0.25, 2.5, 0.05],
  precision: ['Zoom sensitivity', 0.15, 1, 0.05],
  controller: ['Right stick sensitivity', 0.25, 2, 0.05],
  field: ['Field of view', 54, 88, 1],
} as const
export const defaults = {
  sensitivity: 1,
  precision: 0.5,
  controller: 1,
  field: 64,
  invert: false,
  stable: false,
}
export type FlightSettings = typeof defaults
export type Cockpit = { settings: FlightSettings; open: boolean }
const store = 'skybreak.controls.v1'

export function readControls(): FlightSettings {
  const values = { ...defaults }
  try {
    const raw = JSON.parse(localStorage.getItem(store) ?? '{}')
    for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
      const [, min, max] = ranges[key]
      if (Number.isFinite(raw[key])) values[key] = clamp(raw[key], min, max)
    }
    values.invert = raw.invert === true
    values.stable = raw.stable === true
  } catch {
    // Storage may be blocked. The current match still has a full control panel.
  }
  return values
}

export function saveControls(values: FlightSettings) {
  try {
    localStorage.setItem(store, JSON.stringify(values))
  } catch {
    // The in-memory copy lasts for the session.
  }
}

// Match angular response to the vertical view so changing FOV preserves
// perceived pointer travel. The zoom slider scales that movement separately.
export function aimScale(values: FlightSettings, zoom: boolean) {
  const view = Math.tan((values.field * Math.PI) / 360) / Math.tan((64 * Math.PI) / 360)
  return 0.0021 * view * (zoom ? values.precision : 1)
}
