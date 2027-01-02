// Everything the server and the clients agree on: the room, the toys, the shop and Norbert's vocabulary.
export const room = { w: 7.9, h: 9.1 } // half width and height of the play plane
export type Cat = 'hands' | 'throw' | 'shoot' | 'boom' | 'nature' | 'machine' | 'silly' | 'power' | 'care'
export const cats: { id: Cat; name: string }[] = [
  { id: 'hands', name: 'Hands' },
  { id: 'throw', name: 'Throw' },
  { id: 'shoot', name: 'Shoot' },
  { id: 'boom', name: 'Boom' },
  { id: 'nature', name: 'Elements' },
  { id: 'machine', name: 'Machines' },
  { id: 'silly', name: 'Silly' },
  { id: 'power', name: 'Powers' },
  { id: 'care', name: 'Care' },
]
// hold: spawns in your hand, let go to throw. gun: fires from your wall at the cursor.
// stream: works where the cursor is while held. place: one click puts it there.
export type Use = 'hand' | 'hold' | 'gun' | 'stream' | 'place'
export type Tool = { id: string; name: string; cat: Cat; use: Use; cost: number; cool: number; tip: string }
const t = (id: string, name: string, cat: Cat, use: Use, cost: number, cool: number, tip: string): Tool => ({
  id,
  name,
  cat,
  use,
  cost,
  cool,
  tip,
})
export const tools: Tool[] = [
  t('hand', 'Hand', 'hands', 'hand', 0, 0, 'Hold to grab, flick to throw'),
  t('glove', 'Spring glove', 'hands', 'place', 0, 0.32, 'Click him for a punch'),
  t('salmon', 'Salmon', 'hands', 'hold', 90, 0.35, 'Hold it and slap'),
  t('hammer', 'Squeaky mallet', 'hands', 'hold', 260, 0.4, 'Hold it and swing'),

  t('tomato', 'Tomato', 'throw', 'hold', 0, 0.16, 'Click to lob, or hold and flick'),
  t('bowling', 'Bowling ball', 'throw', 'hold', 0, 0.45, 'Heavy. Very heavy'),
  t('pie', 'Cream pie', 'throw', 'hold', 60, 0.4, 'Aim for the face'),
  t('cactus', 'Cactus', 'throw', 'hold', 140, 0.5, 'Sticks to him'),
  t('bricks', 'Brick', 'throw', 'hold', 220, 0.25, 'Simple. Classic'),

  t('tennis', 'Tennis cannon', 'shoot', 'gun', 0, 0.2, 'Hold to fire. Right click swaps side'),
  t('stapler', 'Staple gun', 'shoot', 'gun', 180, 0.085, 'Hold for a lot of staples'),
  t('plunger', 'Plunger bow', 'shoot', 'gun', 320, 0.6, 'Sticks and reels him in'),
  t('rocket', 'Rocket', 'shoot', 'gun', 900, 0.9, 'Follows your cursor'),

  t('bomb', 'Bomb', 'boom', 'hold', 0, 0.6, 'Two seconds, then boom'),
  t('crackers', 'Firecrackers', 'boom', 'hold', 120, 0.7, 'A long string of pops'),
  t('sticky', 'Sticky bombs', 'boom', 'place', 400, 0.25, 'Stick several, click empty air to set them off'),
  t('mine', 'Land mine', 'boom', 'place', 300, 0.5, 'Leave it on the floor'),
  t('nuke', 'The big one', 'boom', 'place', 3000, 14, 'You will know'),

  t('fire', 'Flamethrower', 'nature', 'stream', 350, 0, 'Hold it next to him'),
  t('hose', 'Fire hose', 'nature', 'gun', 160, 0.05, 'Wet things conduct better'),
  t('zap', 'Lightning', 'nature', 'stream', 480, 0, 'Hold near him. Twice as good when wet'),
  t('freeze', 'Freeze ray', 'nature', 'stream', 650, 0, 'Freeze him, then shatter the ice'),
  t('fan', 'Leaf blower', 'nature', 'stream', 100, 0, 'Blows away from your cursor'),
  t('cloud', 'Storm cloud', 'nature', 'place', 550, 4, 'Follows him around'),

  t('anvil', 'Anvil', 'machine', 'place', 130, 0.9, 'Falls where you click'),
  t('pad', 'Launch pad', 'machine', 'place', 240, 0.5, 'Springs whatever lands on it'),
  t('trap', 'Giant mousetrap', 'machine', 'place', 380, 0.8, 'Snap'),
  t('spinner', 'Spin paddle', 'machine', 'place', 700, 2, 'Whirls for eight seconds'),
  t('press', 'Hydraulic press', 'machine', 'place', 1100, 4, 'Makes pancakes'),
  t('piano', 'Grand piano', 'machine', 'place', 1400, 3, 'A dramatic ending'),

  t('banana', 'Banana peel', 'silly', 'hold', 40, 0.3, 'Leave it where he walks'),
  t('duck', 'Rubber duck', 'silly', 'hold', 80, 0.12, 'Never stops bouncing'),
  t('balloon', 'Balloons', 'silly', 'place', 200, 0.3, 'Tie them to him and pop them'),
  t('bees', 'Bees', 'silly', 'place', 520, 3, 'Eight seconds of bees'),
  t('goat', 'Angry goat', 'silly', 'place', 800, 1.5, 'Charges from your side'),

  t('flip', 'Flip gravity', 'power', 'place', 450, 1.5, 'Floor and ceiling trade places'),
  t('slow', 'Slow motion', 'power', 'place', 300, 2, 'Enjoy every detail'),
  t('size', 'Size ray', 'power', 'place', 600, 1, 'Click him: big, small, normal'),
  t('hole', 'Black hole', 'power', 'place', 1800, 6, 'Everything goes in, then out'),

  t('feather', 'Feather', 'care', 'stream', 0, 0, 'Tickle him for a few coins'),
  t('bandage', 'Sewing kit', 'care', 'place', 0, 0.25, 'Patch him up, stitch by stitch'),
  t('cookie', 'Cookie', 'care', 'hold', 30, 0.5, 'Bring it to his mouth'),
]
export const toolOf = (id: string) => tools.find((q) => q.id === id)
// Loose objects in the room. The index travels in the view.
export const kinds = [
  'salmon',
  'hammer',
  'tomato',
  'bowling',
  'pie',
  'cactus',
  'bricks',
  'tennis',
  'plunger',
  'rocket',
  'bomb',
  'crackers',
  'sticky',
  'mine',
  'nuke',
  'cloud',
  'anvil',
  'pad',
  'trap',
  'spinner',
  'press',
  'piano',
  'banana',
  'duck',
  'balloon',
  'bees',
  'goat',
  'hole',
  'cookie',
  'key',
  'plank',
] as const
export type Kind = (typeof kinds)[number]

export type Place = {
  id: string
  name: string
  cost: number
  gravity: number
  friction: number
  bounce: number
  tip: string
}
export const places: Place[] = [
  { id: 'toys', name: 'Toy room', cost: 0, gravity: 1, friction: 0.7, bounce: 0.05, tip: 'Home sweet home' },
  {
    id: 'lab',
    name: 'Crash lab',
    cost: 400,
    gravity: 1,
    friction: 0.6,
    bounce: 0.05,
    tip: 'The floor is a conveyor',
  },
  { id: 'rink', name: 'Ice rink', cost: 900, gravity: 1, friction: 0.03, bounce: 0.1, tip: 'No grip at all' },
  {
    id: 'castle',
    name: 'Bouncy castle',
    cost: 1500,
    gravity: 1,
    friction: 0.6,
    bounce: 0.86,
    tip: 'Every wall throws him back',
  },
  {
    id: 'moon',
    name: 'Moon base',
    cost: 2400,
    gravity: 0.26,
    friction: 0.6,
    bounce: 0.25,
    tip: 'He weighs next to nothing',
  },
]
export type Wear = 'skin' | 'hat' | 'face' | 'body'
export const wardrobe: { id: string; name: string; slot: Wear; cost: number }[] = [
  { id: 'teal', name: 'Teal plush', slot: 'skin', cost: 0 },
  { id: 'pink', name: 'Bubblegum', slot: 'skin', cost: 120 },
  { id: 'lemon', name: 'Lemon', slot: 'skin', cost: 120 },
  { id: 'plum', name: 'Plum', slot: 'skin', cost: 180 },
  { id: 'zebra', name: 'Zebra', slot: 'skin', cost: 400 },
  { id: 'gold', name: 'Solid gold', slot: 'skin', cost: 2500 },
  { id: 'cone', name: 'Party hat', slot: 'hat', cost: 0 },
  { id: 'chef', name: 'Chef hat', slot: 'hat', cost: 150 },
  { id: 'cowboy', name: 'Cowboy hat', slot: 'hat', cost: 250 },
  { id: 'traffic', name: 'Traffic cone', slot: 'hat', cost: 300 },
  { id: 'propeller', name: 'Propeller cap', slot: 'hat', cost: 450 },
  { id: 'crown', name: 'Crown', slot: 'hat', cost: 1200 },
  { id: 'shades', name: 'Sunglasses', slot: 'face', cost: 100 },
  { id: 'moustache', name: 'Moustache', slot: 'face', cost: 160 },
  { id: 'clown', name: 'Clown nose', slot: 'face', cost: 200 },
  { id: 'monocle', name: 'Monocle', slot: 'face', cost: 350 },
  { id: 'tie', name: 'Office tie', slot: 'body', cost: 100 },
  { id: 'tutu', name: 'Tutu', slot: 'body', cost: 260 },
  { id: 'cape', name: 'Hero cape', slot: 'body', cost: 500 },
  { id: 'ring', name: 'Duck float', slot: 'body', cost: 420 },
]
export type Look = Record<Wear, string>
export const plain: Look = { skin: 'teal', hat: '', face: '', body: '' }

// Body parts in the order of the view. T-pose centers for a dummy standing on y = 0.
export const parts = [
  'head',
  'chest',
  'belly',
  'armL',
  'foreL',
  'armR',
  'foreR',
  'legL',
  'shinL',
  'legR',
  'shinR',
] as const
export type Part = (typeof parts)[number]
export const P = Object.fromEntries(parts.map((p, i) => [p, i])) as Record<Part, number>

export const faces = [
  'calm',
  'happy',
  'scared',
  'hurt',
  'dizzy',
  'zapped',
  'frozen',
  'burning',
  'giggle',
  'asleep',
  'angry',
  'flat',
  'apart',
  'pie',
] as const
export type Face = (typeof faces)[number]

// Speech bubbles. Events carry the topic and the index, so every client reads the same line.
export const lines = {
  hello: [
    'Hi! I signed a waiver.',
    'Is it lunch yet?',
    'New here. What does this job involve?',
    'I love this room!',
  ],
  idle: [
    'Quiet today. I like it.',
    'My therapist is also a pillow.',
    'Forty percent cotton, sixty percent regret.',
    'You have kind eyes. Probably.',
    'I used to be a cushion.',
    'Employee of the month. Only employee.',
    'Do I smell fabric softener?',
    'Nice weather in here.',
  ],
  scared: [
    'What is THAT for?',
    'We can talk about this!',
    'Not the face!',
    'Please read page nine!',
    'Oh no no no no',
  ],
  hurt: [
    'Ow!',
    'My good side!',
    'That was my other good side!',
    'Rude!',
    'My stuffing!',
    'Who raised you?',
    'Oof!',
  ],
  big: [
    'I saw my whole childhood!',
    'Worth every penny!',
    'Tell my pillow I love her!',
    'Is my head still on?',
  ],
  fire: ['HOT HOT HOT', 'I am highly flammable!', 'Stop, drop, and scream!'],
  zap: ['BZZZZT', 'I can taste purple!', 'My hair looks GREAT'],
  cold: ['C-c-cold', 'Brrr!'],
  wet: ['Dry clean only!', 'Glub!'],
  tickle: ['Hee hee! Stop it!', 'Not the tummy!', 'Ha ha ha! Okay, okay!'],
  love: ['Oh. Thank you.', 'That is so nice. Is it a trap?', 'You missed a stitch.', 'Best day ever!'],
  eat: ['Chocolate chip!', 'Crumbs for later.', 'Is this an apology?'],
  apart: ['I have gone to pieces.', 'Some assembly required!', 'Has anyone seen my legs?'],
  whole: ['All back in one piece!', 'Good as new. Mostly.', 'That tickled.', 'Was my arm always there?'],
  revenge: ['Your turn!', 'How do YOU like it?', 'Ha! Got you!', 'I have unionised!'],
  sleep: ['Zzz', 'Five more minutes'],
  bees: ['BEES!', 'Why is it always bees?'],
  goat: ['Is that a goat?', 'Nice goat. Nice goat!'],
  up: ['This is fine.', 'I can see my house!', 'I can fly! Sort of!'],
  big2: ['Who is small NOW?', 'Why is my voice so high?'],
} satisfies Record<string, string[]>
export type Topic = keyof typeof lines

export const rules = {
  stuffing: 620, // damage he takes before he falls apart
  chain: 2.6, // seconds a combo survives
  apart: 3.4,
  mend: 1,
  turn: 50, // seconds each player is Norbert
  props: 44,
  prize: 120, // coins for taking him apart, more with each repair
}
export const multiplier = (combo: number) => Math.min(5, 1 + Math.floor(combo / 8) * 0.5)
