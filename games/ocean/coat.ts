// One small, validated integer travels with the animal. Negative values are server-only.
export const pigments = [
  ['Natural', '#899da3'],
  ['Shale', '#556977'],
  ['Seagrass', '#82947a'],
  ['Ochre', '#b98459'],
  ['Sand', '#c3af89'],
  ['Clay', '#905f59'],
] as const
export const markings = ['Original', 'Bands', 'Speckles', 'Marbling'] as const
export const paleSpots = -1
export const coatCount = pigments.length * markings.length
export const validCoat = (n: number) => (Number.isInteger(n) && n >= 0 && n < coatCount ? n : 0)
