import { z } from 'zod'
import { coatCount, paleSpots } from './coat'
import { kinds, rules } from './data'
import { route } from './migration'
import type { Animal } from './sim'

// One portable creature. Points, inventory, location and combat state belong to a match.
export const creatureSchema = z
  .strictObject({
    kind: z.enum(kinds).exclude(['human']),
    coat: z.int().min(paleSpots).lt(coatCount),
    growth: z
      .int()
      .min(rules.baby * 10000)
      .max(rules.mega * 10000),
    zone: z.enum(['tropics', 'open', 'antarctica', 'jungle']),
    start: z.int().min(0).max(5),
    visited: z.int().min(0).max(255),
    stops: z.int().min(0).max(63),
    meals: z.int().min(0).max(65535),
    offDiet: z.int().min(0).max(65535),
    prime: z.boolean(),
  })
  .refine((s) => {
    const size = route({ ...s, stops: [] }).length
    return (
      s.start < size &&
      s.stops < 1 << size &&
      s.offDiet <= s.meals &&
      (s.growth <= 10000 || s.prime) &&
      (s.growth <= rules.prime * 10000 || s.kind === 'shark') &&
      // Diet changes after adulthood cannot revoke an earned Prime qualification.
      (!s.prime || (s.growth >= 10000 && s.meals > 0 && s.stops === (1 << size) - 1))
    )
  })
export type CreatureSave = z.infer<typeof creatureSchema>

export function captureCreature(a: Animal): CreatureSave | undefined {
  if (a.bot || a.kind === 'human' || a.hp <= 0) return
  const m = a.migration
  return {
    kind: a.kind,
    coat: a.coat,
    // A restored fraction can be just below its original integer in floating point.
    growth: Math.floor(a.b.g * 10000 + 1e-8),
    zone: m.zone,
    start: m.start,
    visited: Math.min(m.visited, 255),
    stops: m.stops.reduce((mask, stop) => mask | (1 << stop), 0),
    meals: Math.min(a.meals, 65535),
    offDiet: Math.min(a.offDiet, 65535),
    prime: a.prime,
  }
}
