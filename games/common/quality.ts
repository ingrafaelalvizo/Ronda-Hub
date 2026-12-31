// Graphics preference. Kept apart from the renderer so the hub can show it without loading three.js.
export type Tier = 'low' | 'medium' | 'high' | 'ultra'
export type Quality = 'auto' | Tier
export const qualities: { value: Quality; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'ultra', label: 'Ultra' },
]
export function readQuality(): Quality {
  const v = typeof localStorage === 'undefined' ? null : localStorage.getItem('ronda-quality')
  return qualities.some((q) => q.value === v) ? (v as Quality) : 'auto'
}
export function saveQuality(q: Quality) {
  localStorage.setItem('ronda-quality', q)
  window.dispatchEvent(new CustomEvent('ronda-quality'))
}
