export type Stroke = { color: string; width: number; points: number[] }
export const colors = [
  '#22223a',
  '#60728c',
  '#c1394f',
  '#f77851',
  '#ffb733',
  '#7e392f',
  '#3aa075',
  '#154f62',
  '#4f82ec',
  '#7144ac',
  '#ec82be',
  '#ffdcc1',
]
export function validStroke(v: unknown): v is Stroke {
  if (!v || typeof v !== 'object') return false
  const s = v as Stroke
  return (
    (s.color === 'erase' || /^#[a-fA-F0-9]{6}$/.test(s.color)) &&
    [4, 9, 20, 38].includes(s.width) &&
    Array.isArray(s.points) &&
    s.points.length >= 2 &&
    s.points.length <= 480 &&
    s.points.length % 2 === 0 &&
    s.points.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000) &&
    JSON.stringify(s).length <= 3000
  )
}
