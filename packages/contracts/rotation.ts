export function dayNumber(date = new Date()) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
}
// Keep the rest of the catalog in familiar order. Each game visits each featured position once per cycle.
export function featuredFirst<T>(items: T[], day: number): T[] {
  if (items.length < 3) return items.slice()
  const n = items.length
  const from = ((day % n) + n) % n
  const other = (from + Math.floor(n / 2)) % n
  return [items[from], items[other], ...items.filter((_, i) => i !== from && i !== other)]
}
