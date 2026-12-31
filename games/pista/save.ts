// The saved project of a room owner. Version 1 came from the old form-based workshop.
import { cleanCar, fromParts, newCar, toParts, type Car } from './car'
import { validData } from './course'
import { maxPieces, type TrackData } from './track'

export const slotCount = 6
export const maxRecords = 6
export type Garage = { car: Car; slots: (Car | null)[] }
// Ghost samples hold x, y, z in centimetres and the rotation in thousandths, ten per second.
export type Rec = { uid: string; name: string; time: number; car: Car; ghost: number[] }
export type Save = {
  version: 2
  plans: Record<
    string,
    {
      design: { parts: number[]; board: never[]; program: string; auto: boolean }
      history: never[]
      mission: number
      complete: never[]
    }
  >
  cars: Record<string, Garage>
  tracks: (TrackData | null)[]
  records: Record<string, Rec[]>
  legacy?: unknown
}
export const ghostStep = 7
export const maxGhost = 10 * 240 * ghostStep
const obj = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
export const planOf = (car: Car): Save['plans'][string] => ({
  design: { parts: toParts(car), board: [], program: '', auto: false },
  history: [],
  mission: 0,
  complete: [],
})
export const emptySave = (owner: string): Save => ({
  version: 2,
  plans: { all: planOf(newCar()) },
  cars: { [owner]: garage() },
  tracks: Array.from({ length: slotCount }, () => null),
  records: {},
})
export const garage = (car = newCar()): Garage => ({
  car,
  slots: Array.from({ length: slotCount }, () => null),
})
export function cleanRec(raw: unknown): Rec | undefined {
  const r = obj(raw)
  if (!r || typeof r.uid !== 'string' || typeof r.time !== 'number' || !(r.time > 1 && r.time < 3600)) return
  const ghost =
    Array.isArray(r.ghost) &&
    r.ghost.length <= maxGhost &&
    r.ghost.length % ghostStep === 0 &&
    r.ghost.every((v) => Number.isSafeInteger(v))
      ? (r.ghost as number[])
      : []
  return {
    uid: r.uid.slice(0, 64),
    name: typeof r.name === 'string' ? r.name.slice(0, 32) : 'Someone',
    time: r.time,
    car: cleanCar(r.car),
    ghost,
  }
}
export function readSave(raw: unknown, owner: string): Save {
  const save = emptySave(owner),
    d = obj(raw)
  if (!d) {
    if (raw !== undefined && raw !== null) save.legacy = raw
    return save
  }
  if (d.version === 1 && obj(d.plans)) {
    // Convert every old design into the closest new car and keep the document.
    for (const [uid, plan] of Object.entries(obj(d.plans)!).slice(0, 24)) {
      const parts = obj(obj(plan)?.design)?.parts
      if (!Array.isArray(parts)) continue
      save.cars[uid === 'all' ? owner : uid.slice(0, 64)] = garage(fromParts(parts))
    }
    save.legacy = raw
  } else if (d.version === 2) {
    for (const [uid, g] of Object.entries(obj(d.cars) ?? {}).slice(0, 24)) {
      const o = obj(g)
      if (!o) continue
      const next = garage(cleanCar(o.car))
      if (Array.isArray(o.slots))
        next.slots = next.slots.map((_, i) =>
          obj((o.slots as unknown[])[i]) ? cleanCar((o.slots as unknown[])[i]) : null,
        )
      save.cars[uid.slice(0, 64)] = next
    }
    if (Array.isArray(d.tracks))
      save.tracks = save.tracks.map((_, i) => {
        const t = obj((d.tracks as unknown[])[i])
        return t && Array.isArray(t.pieces) && t.pieces.length <= maxPieces
          ? (validData(t, false) ?? null)
          : null
      })
    for (const [id, list] of Object.entries(obj(d.records) ?? {}).slice(0, 16))
      if (Array.isArray(list))
        save.records[id.slice(0, 24)] = list
          .map(cleanRec)
          .filter((r): r is Rec => !!r)
          .slice(0, maxRecords)
    if (d.legacy !== undefined) save.legacy = d.legacy
  } else save.legacy = raw
  if (!own(save.cars, owner)) save.cars[owner] = garage()
  save.plans = { all: planOf(save.cars[owner].car) }
  return save
}
// Rounds a record in. Returns true when it is a personal best.
export function addRecord(save: Save, track: string, rec: Rec) {
  const list = own(save.records, track) ? save.records[track] : [],
    mine = list.find((r) => r.uid === rec.uid)
  if (mine && mine.time <= rec.time) return false
  save.records[track] = [...list.filter((r) => r.uid !== rec.uid), rec]
    .sort((a, b) => a.time - b.time)
    .slice(0, maxRecords)
  return true
}
