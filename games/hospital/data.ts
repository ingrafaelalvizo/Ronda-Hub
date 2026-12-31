// Medicine, conditions, prices and upgrades. Shared by the server and the client.
import type { Kind } from './proc'

export type ClueKey = 'chest' | 'temp' | 'reflex' | 'eyes' | 'touch'
export const clueKeys: ClueKey[] = ['chest', 'temp', 'reflex', 'eyes', 'touch']
export const tools = [
  { key: 'chest', name: 'Stethoscope', how: 'Hold it on the chest until the sound is clear' },
  { key: 'temp', name: 'Thermometer', how: 'Hold it still on the forehead' },
  { key: 'reflex', name: 'Reflex hammer', how: 'Tap right below a knee' },
  { key: 'eyes', name: 'Penlight', how: 'Hold the light on each eye' },
  { key: 'touch', name: 'Gentle press', how: 'Tap each glowing spot to check for soreness' },
] as const
export type Clues = Record<ClueKey, string>
export const signs: Record<ClueKey, Record<string, string>> = {
  chest: {
    clear: 'Clear breathing',
    crackle: 'Crackly breathing',
    wheeze: 'Wheezing',
    gurgle: 'Loud tummy gurgles',
    skip: 'Heart skips a beat',
    racing: 'Racing heart',
  },
  temp: { normal: '36.8 °C, normal', mild: '37.9 °C, warm', high: '39.4 °C, fever' },
  reflex: {
    absent: 'No reflex',
    normal: 'Normal kick',
    slow: 'Slow kick',
    jumpy: 'Very jumpy kick',
    sore: 'Too sore to kick',
  },
  eyes: {
    cloudy: 'Clouded lens',
    normal: 'Normal eyes',
    watery: 'Watery eyes',
    swirly: 'Pupils drift apart',
  },
  touch: {
    none: 'Nothing hurts',
    head: 'Head hurts',
    tummy: 'Tummy hurts',
    side: 'Lower right side hurts',
    arm: 'Arm hurts',
    hand: 'Hand hurts',
    leg: 'Leg hurts',
    chest: 'Chest aches',
  },
}
export const meds = [
  { name: 'Sniffex', use: 'Colds', color: 0x4aa8ff },
  { name: 'Clearine', use: 'Allergies', color: 0xffc93c },
  { name: 'Tumtum', use: 'Tummy bugs', color: 0x59c36a },
  { name: 'Amoxa', use: 'Infections', color: 0xff6a5e },
  { name: 'Fizzaway', use: 'Hiccups', color: 0xb57bff },
  { name: 'Calmazine', use: 'Giggles', color: 0xff8fc0 },
  { name: 'Ceftabil', use: 'Infections, backup', color: 0x2ec4b6 },
  { name: 'Minty X', use: 'Backup for everything else', color: 0xf59a3c },
  { name: 'Snorezine', use: 'Sleep', color: 0x5a63c8 },
  { name: 'Zoomex', use: 'Constipation', color: 0x9a6b45 },
] as const
export type Need = Exclude<Kind, 'fix' | 'power'> | 'rest'
export type Condition = {
  name: string
  say: string[]
  clues: Clues
  plan: Need[]
  med?: number
  pay: number
  walk: boolean
  urgency: 0 | 1 | 2
  tier: 0 | 1 | 2 | 3 // how late it appears
  note: string
}
const c = (chest: string, temp: string, reflex: string, eyes: string, touch: string): Clues => ({
  chest,
  temp,
  reflex,
  eyes,
  touch,
})
export const conditions = {
  cold: {
    name: 'Common cold',
    say: ['My nose is a waterfall', 'I sneezed my hat off'],
    clues: c('crackle', 'mild', 'normal', 'normal', 'none'),
    plan: ['rx'],
    med: 0,
    pay: 130,
    walk: true,
    urgency: 0,
    tier: 0,
    note: 'Crackly breathing, warm',
  },
  hay: {
    name: 'Hay fever',
    say: ['A flower looked at me', 'I am allergic to spring'],
    clues: c('wheeze', 'normal', 'normal', 'watery', 'none'),
    plan: ['rx'],
    med: 1,
    pay: 130,
    walk: true,
    urgency: 0,
    tier: 0,
    note: 'Wheezing, watery eyes',
  },
  tummy: {
    name: 'Tummy bug',
    say: ['The office sushi was on sale', 'My stomach is singing'],
    clues: c('gurgle', 'mild', 'normal', 'normal', 'tummy'),
    plan: ['rx'],
    med: 2,
    pay: 140,
    walk: true,
    urgency: 0,
    tier: 0,
    note: 'Gurgles, warm, tummy hurts',
  },
  ear: {
    name: 'Ear infection',
    say: ['My ear is hot and grumpy', 'Everything sounds like soup'],
    clues: c('clear', 'high', 'normal', 'normal', 'head'),
    plan: ['rx'],
    med: 3,
    pay: 150,
    walk: true,
    urgency: 0,
    tier: 0,
    note: 'Fever, head hurts, clear chest',
  },
  hiccups: {
    name: 'Hiccup storm',
    say: ['Day four of... hic!', 'I hic scared hic the dog'],
    clues: c('clear', 'normal', 'jumpy', 'normal', 'none'),
    plan: ['rx'],
    med: 4,
    pay: 140,
    walk: true,
    urgency: 0,
    tier: 0,
    note: 'Jumpy reflex, all else normal',
  },
  giggles: {
    name: 'Giggle fever',
    say: ['Hahaha it hurts haha', 'I laughed at a funeral, haha, help'],
    clues: c('racing', 'high', 'jumpy', 'watery', 'none'),
    plan: ['rx'],
    med: 5,
    pay: 160,
    walk: true,
    urgency: 0,
    tier: 1,
    note: 'Fever, racing heart, very jumpy',
  },
  flu: {
    name: 'Big flu',
    say: ['I am ninety percent blanket', 'Even my hair is tired'],
    clues: c('crackle', 'high', 'slow', 'watery', 'none'),
    plan: ['shot'],
    pay: 180,
    walk: true,
    urgency: 0,
    tier: 0,
    note: 'Crackly breathing, high fever, slow kick',
  },
  sting: {
    name: 'Bee sting allergy',
    say: ['A bee took it personally', 'My arm is now a balloon'],
    clues: c('wheeze', 'normal', 'normal', 'normal', 'arm'),
    plan: ['shot'],
    pay: 210,
    walk: true,
    urgency: 1,
    tier: 1,
    note: 'Wheezing, arm hurts, can still kick',
  },
  dry: {
    name: 'Dehydration',
    say: ['I ran a marathon in a bear suit', 'I drink only coffee'],
    clues: c('racing', 'mild', 'slow', 'normal', 'none'),
    plan: ['drip'],
    pay: 210,
    walk: true,
    urgency: 1,
    tier: 1,
    note: 'Racing heart, warm, slow kick',
  },
  splinter: {
    name: 'Giant splinter',
    say: ['The fence won', 'It came with the bookshelf'],
    clues: c('clear', 'normal', 'normal', 'normal', 'hand'),
    plan: ['splinter'],
    pay: 190,
    walk: true,
    urgency: 0,
    tier: 1,
    note: 'Hand hurts, all else normal',
  },
  cut: {
    name: 'Deep cut',
    say: ['The tuna can fought back', 'I juggled one knife too many'],
    clues: c('racing', 'normal', 'normal', 'normal', 'hand'),
    plan: ['stitch'],
    pay: 260,
    walk: true,
    urgency: 1,
    tier: 1,
    note: 'Racing heart, hand hurts',
  },
  bump: {
    name: 'Bumped head',
    say: ['Low door, tall me', 'Who are all of you? Both of you?'],
    clues: c('clear', 'normal', 'slow', 'swirly', 'head'),
    plan: ['rest'],
    pay: 220,
    walk: true,
    urgency: 1,
    tier: 1,
    note: 'Pupils drift, slow kick, head hurts',
  },
  arm: {
    name: 'Broken arm',
    say: ['The trampoline had a limit', 'It should not bend here'],
    clues: c('clear', 'normal', 'normal', 'normal', 'arm'),
    plan: ['cast'],
    pay: 390,
    walk: true,
    urgency: 1,
    tier: 1,
    note: 'Arm hurts, clear chest',
  },
  leg: {
    name: 'Broken leg',
    say: ['I skied. The tree did not', 'My shin has two opinions'],
    clues: c('clear', 'normal', 'sore', 'normal', 'leg'),
    plan: ['cast'],
    pay: 410,
    walk: false,
    urgency: 1,
    tier: 1,
    note: 'Leg hurts, too sore to kick',
  },
  toy: {
    name: 'Swallowed toy',
    say: ['I squeak when I sit', 'It was a very small duck'],
    clues: c('gurgle', 'normal', 'normal', 'normal', 'tummy'),
    plan: ['toy', 'rest'],
    pay: 760,
    walk: true,
    urgency: 1,
    tier: 2,
    note: 'Gurgles, tummy hurts, no fever',
  },
  appendix: {
    name: 'Appendicitis',
    say: ['Someone is poking me from inside', 'My side is on fire'],
    clues: c('racing', 'high', 'normal', 'normal', 'side'),
    plan: ['appendix', 'rest'],
    pay: 820,
    walk: false,
    urgency: 1,
    tier: 2,
    note: 'Fever, lower right side hurts',
  },
  numbLeg: {
    name: 'Fracture with absent reflex',
    say: ['I landed on my leg. Now my knee won’t kick', 'I cannot feel the tap on my knee'],
    clues: c('clear', 'normal', 'absent', 'normal', 'leg'),
    plan: ['xray', 'cast'],
    pay: 540,
    walk: false,
    urgency: 1,
    tier: 2,
    note: 'Numb knee after a fall',
  },
  numb: {
    name: 'Sleeping nerves',
    say: ['My knee stopped kicking', 'My reflexes went on vacation'],
    clues: c('clear', 'normal', 'absent', 'normal', 'none'),
    plan: ['therapy'],
    pay: 310,
    walk: true,
    urgency: 1,
    tier: 1,
    note: 'No reflex',
  },
  sprain: {
    name: 'Stiff wrist',
    say: ['I cannot bend it after all that knitting', 'My wrist is stuck'],
    clues: c('clear', 'normal', 'slow', 'normal', 'hand'),
    plan: ['therapy'],
    pay: 205,
    walk: true,
    urgency: 0,
    tier: 0,
    note: 'Limited movement',
  },
  lens: {
    name: 'Clouded lens',
    say: ['Everything looks foggy', 'There is a halo around every light'],
    clues: c('clear', 'normal', 'normal', 'cloudy', 'none'),
    plan: ['eye', 'rest'],
    pay: 870,
    walk: true,
    urgency: 1,
    tier: 2,
    note: 'Clouded lens',
  },
  heart: {
    name: 'Broken heart',
    say: ['She took the cat', 'It goes boom, then nothing, then boom'],
    clues: c('skip', 'normal', 'slow', 'normal', 'chest'),
    plan: ['heart', 'rest'],
    pay: 1300,
    walk: false,
    urgency: 2,
    tier: 3,
    note: 'Heart skips, chest aches',
  },
} satisfies Record<string, Condition>
export type Illness = keyof typeof conditions
export const illnesses = Object.keys(conditions) as Illness[]
export const cond = (id: string): Condition => conditions[id as Illness]
// Pick the most informative tool for a patient who can't describe their condition.
export function checkFor(id: Illness): ClueKey {
  if (id === 'heart') return 'chest'
  if (id === 'lens') return 'eyes'
  if (cond(id).clues.reflex === 'absent') return 'reflex'
  if (cond(id).clues.temp === 'high') return 'temp'
  return cond(id).clues.touch !== 'none' ? 'touch' : 'chest'
}

// Each selection launches its own hands-on procedure, even off the care plan.
export const procedures = [
  'rx',
  'shot',
  'drip',
  'therapy',
  'xray',
  'cast',
  'splinter',
  'stitch',
  'toy',
  'appendix',
  'eye',
  'heart',
  'cpr',
] as const satisfies ReadonlyArray<Need>
export const careLabel: Record<Need, string> = {
  exam: 'Examine',
  rx: 'Prescription',
  shot: 'Injection',
  drip: 'IV drip',
  therapy: 'Physical therapy',
  xray: 'X-ray',
  cast: 'Cast',
  splinter: 'Remove splinter',
  stitch: 'Stitches',
  toy: 'Recover toy',
  appendix: 'Appendix surgery',
  eye: 'Lens repair',
  heart: 'Heart repair',
  cpr: 'CPR',
  rest: 'Ward rest',
}
export function carePlan(known: string, need: readonly Need[], arrest: number): Need[] {
  if (arrest) return ['cpr']
  if (need[0] !== 'exam' || !known) return [...need]
  const plan = [...cond(known).plan]
  if (need.includes('rest') && !plan.includes('rest')) plan.push('rest')
  return plan
}
export const orders = [
  ['rx', 'Prescription', 'Fill a bag at the pharmacy'],
  ['shot', 'Injection', 'Give a shot at the bedside'],
  ['drip', 'IV fluids', 'Set up a drip'],
  ['minor', 'Minor procedure', 'Cast, stitches or splinter removal'],
  ['surgery', 'Surgery', 'Operate in theatre'],
  ['rest', 'Observation', 'Monitor recovery in the ward'],
  ['therapy', 'Physical therapy', 'Guide movement at the bedside'],
] as const
export function orderFor(id: string) {
  const first = cond(id).plan.find((n) => n !== 'xray')!
  if (['cast', 'stitch', 'splinter'].includes(first)) return 'minor'
  if (['heart', 'eye', 'toy', 'appendix'].includes(first)) return 'surgery'
  return first
}
// Patients allergic to the first choice get the backup.
export const backup = (med: number) => (med === 3 ? 6 : 7)
export const dose = (weight: number) => Math.max(1, Math.round(weight / 20))

export const needText: Record<Need, [title: string, place: string]> = {
  exam: ['Choose care', 'exam room'],
  rx: ['Needs medicine', 'pharmacy'],
  shot: ['Needs an injection', 'exam room'],
  drip: ['Needs a drip', 'exam room'],
  splinter: ['Splinter to remove', 'exam room'],
  stitch: ['Needs stitches', 'exam room'],
  xray: ['Needs an x-ray', 'x-ray'],
  cast: ['Needs a cast', 'exam room'],
  toy: ['Needs surgery', 'theatre'],
  appendix: ['Needs surgery', 'theatre'],
  therapy: ['Needs therapy', 'exam room'],
  eye: ['Needs eye surgery', 'theatre'],
  heart: ['Needs heart surgery', 'theatre'],
  cpr: ['Needs CPR now', 'right here'],
  rest: ['Needs rest', 'ward'],
}
export const upgrades = {
  shoes: { name: 'Comfy shoes', note: 'The whole crew walks 15% faster', cost: 250 },
  chairs: { name: 'Massage chairs', note: 'Waiting patients stay calm for longer', cost: 220 },
  defib: { name: 'Fast defibrillator', note: 'Charges twice as fast', cost: 300 },
  xray: { name: 'Sharp x-ray', note: 'Short exposure and a clearer film', cost: 350 },
  beds: { name: 'Two more ward beds', note: 'Six patients can rest at once', cost: 400 },
  lamp: { name: 'Theatre lamps', note: 'More room for error in every surgery', cost: 450 },
  nurse: { name: 'Extra nurse', note: 'One more AI nurse for this shift', cost: 600 },
  theatre: { name: 'Second theatre', note: 'Two surgeries at the same time', cost: 800 },
} as const
export type Upgrade = keyof typeof upgrades
export const upgradeIds = Object.keys(upgrades) as Upgrade[]

export const names = [
  'Ada',
  'Bram',
  'Cleo',
  'Dario',
  'Edith',
  'Fynn',
  'Greta',
  'Hugo',
  'Ines',
  'Jonas',
  'Kaya',
  'Lior',
  'Mabel',
  'Nico',
  'Olga',
  'Pablo',
  'Quinn',
  'Rosa',
  'Sami',
  'Tilda',
  'Uma',
  'Viggo',
  'Wanda',
  'Xavi',
  'Yuki',
  'Zoe',
  'Bea',
  'Omar',
  'Pia',
  'Rolf',
  'Selma',
  'Teo',
]
export const surnames = [
  'Plum',
  'Biscuit',
  'Turnip',
  'Waffle',
  'Mumble',
  'Pickle',
  'Doodle',
  'Button',
  'Wobble',
  'Sprocket',
  'Noodle',
  'Crumb',
  'Marble',
  'Pepper',
  'Tumble',
  'Fidget',
  'Puddle',
  'Bramble',
  'Gravy',
  'Mitten',
]
export type EventKind =
  'ambulance' | 'crash' | 'power' | 'outbreak' | 'vip' | 'broken' | 'collapse' | 'sleepwalk'
export const eventText: Record<EventKind, [title: string, sub: string]> = {
  ambulance: ['Ambulance incoming', 'A critical patient lands in the emergency room'],
  crash: ['Bouncy castle disaster', 'Three patients at once, east doors'],
  power: ['Power cut', 'Restart the generator, north-east room'],
  outbreak: ['Sneeze outbreak', 'Grab a mask in the hall before you catch it'],
  vip: ['A celebrity walks in', 'Double pay, very little patience'],
  broken: ['Machine down', 'Something is sparking. Repair it'],
  collapse: ['Collapse in the waiting room', 'Start CPR right there'],
  sleepwalk: ['Sleepwalker on the loose', 'Guide them back before they reach the street'],
}
