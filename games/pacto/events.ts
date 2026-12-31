import type { Goods } from './shared'
export type Outcome = {
  label: string
  note: string
  cost?: Partial<Goods>
  gain?: Partial<Goods>
  mood?: number
  people?: number
  militia?: number
}
export type Tale = { id: string; who: string; title: string; text: string; a: Outcome; b: Outcome }
// The second choice never costs goods. It also applies when nobody answers in time.
export const tales: Tale[] = [
  {
    id: 'minstrels',
    who: 'Minstrel',
    title: 'Minstrels at the gate',
    text: 'We play three songs. We know only two.',
    a: { label: 'Hire them', note: '−6 gold, +20 happiness', cost: { coin: 6 }, mood: 20 },
    b: { label: 'Cover your ears', note: 'Nothing changes' },
  },
  {
    id: 'settlers',
    who: 'Wanderer',
    title: 'Two families by the road',
    text: 'We walked for nine days. Is there soup?',
    a: { label: 'Share the soup', note: '−8 grain, +2 people', cost: { food: 8 }, people: 2 },
    b: { label: 'Point them downriver', note: '−4 happiness', mood: -4 },
  },
  {
    id: 'goose',
    who: 'Farmer',
    title: 'The golden goose',
    text: 'She laid one! The whole street is fighting over her.',
    a: { label: 'Take the goose', note: '+12 gold, −12 happiness', gain: { coin: 12 }, mood: -12 },
    b: { label: 'Leave her in the pond', note: '+8 happiness', mood: 8 },
  },
  {
    id: 'veteran',
    who: 'Old captain',
    title: 'A captain wants work',
    text: 'I beat a bear once. The bear says otherwise.',
    a: { label: 'Give them a sword', note: '−7 gold, +2 guards', cost: { coin: 7 }, militia: 2 },
    b: { label: 'Offer a bench', note: '+3 happiness', mood: 3 },
  },
  {
    id: 'forest',
    who: 'Forester',
    title: 'The oldest oak',
    text: 'It would build half a street. Children climb it daily.',
    a: { label: 'Cut it down', note: '+16 wood, −14 happiness', gain: { wood: 16 }, mood: -14 },
    b: { label: 'Hang a swing', note: '+10 happiness', mood: 10 },
  },
  {
    id: 'mason',
    who: 'Mason',
    title: 'A crooked shipment',
    text: 'These stones fell off a cart. Do not ask whose.',
    a: { label: 'Buy them quietly', note: '−5 gold, +14 stone', cost: { coin: 5 }, gain: { rock: 14 } },
    b: { label: 'Return the stones', note: '+6 happiness', mood: 6 },
  },
  {
    id: 'mice',
    who: 'Miller',
    title: 'Mice in the granary',
    text: 'They are well organized. I think they have a leader.',
    a: { label: 'Bring in cats', note: '−4 gold, +5 happiness', cost: { coin: 4 }, mood: 5 },
    b: { label: 'Negotiate with the mice', note: '−5 grain', gain: { food: -5 } },
  },
  {
    id: 'wedding',
    who: 'Baker',
    title: 'A wedding in the square',
    text: 'The cake is taller than the groom. We need more flour.',
    a: {
      label: 'Send flour',
      note: '−7 grain, +1 person, +15 happiness',
      cost: { food: 7 },
      people: 1,
      mood: 15,
    },
    b: { label: 'Send a card', note: '+2 happiness', mood: 2 },
  },
  {
    id: 'tax',
    who: 'Treasurer',
    title: 'A small, friendly tax',
    text: 'People will barely notice. I wrote it in tiny letters.',
    a: { label: 'Collect it', note: '+14 gold, −16 happiness', gain: { coin: 14 }, mood: -16 },
    b: { label: 'Tear it up', note: '+6 happiness', mood: 6 },
  },
  {
    id: 'raft',
    who: 'Fisher',
    title: 'A raft adrift',
    text: 'Timber, no crew, and one very calm chicken.',
    a: {
      label: 'Salvage it',
      note: '−1 guard, +12 wood, +6 grain',
      gain: { wood: 12, food: 6 },
      militia: -1,
    },
    b: { label: 'Adopt the chicken', note: '+5 happiness', mood: 5 },
  },
]
export const tale = (id: string) => tales.find((t) => t.id === id)
