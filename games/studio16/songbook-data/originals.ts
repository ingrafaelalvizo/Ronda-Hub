import type { Song } from '../songbook'

// Each phrase has four bars of eighth notes. Numbers are scale degrees, A–D
// continue above 9, a dash ties the previous note and a dot leaves a rest.
const scales = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mix: [0, 2, 4, 5, 7, 9, 10],
}
// Bass and guitar patterns pick the root, third, fifth or octave of the
// current chord. Drum symbols refer to the studio kit, one row per voice.
const grooves = {
  'Boom bap': ['1--.5-1.', '..3.5..3', '0..0.0..', '..1...1.', '22222.23'],
  'Lo-fi': ['1--.3-5.', '1.3--.5.', '0....0..', '..1...1.', '2.22.2.3'],
  Trap: ['1---8..5', '.3-.5-..', '0..0..0.', '....1...', '222.2232'],
  'Synth pop': ['1.8.5.38', '1.5.3.5.', '0...0.0.', '..1...1.', '.222.223'],
  'City pop': ['15.8-531', '..35.3.5', '0..0.0.0', '..1...1.', '2.232.23'],
  'Dance pop': ['1.511.58', '.5.3.8.3', '0.0.0.0.', '..1...1.', '.32..323'],
  'Indie folk': ['1--.5--3', '13585353', '0...0...', '..1...1.', '..2.2.2.'],
  'Dream pop': ['1---.58.', '1-3-5--8', '0...0..0', '..1...1.', '.2.3.2.2'],
  Garage: ['1.111.35', '1.5.1535', '0..00.0.', '..1...1.', '22222223'],
  'Night pop': ['1--.5.8.', '.3.5..31', '0...0..0', '..1...1.', '.2.2.2.3'],
  Disco: ['1.8.15.8', '.5.3.5.3', '0.0.0.0.', '..1...1.', '.3.2.3.2'],
  'Slow jam': ['1---..5.', '15.3.5..', '0....0..', '....1...', '2.22.2.2'],
  Rock: ['1.115-31', '1.5.1.53', '0..00...', '..1...1.', '22232223'],
  'Bossa nova': ['1--.5--.', '3..5..3.', '0..00..0', '..1..1..', '2.2.2.2.'],
  Funk: ['1.58..31', '..35.5.3', '0..0.0..', '..1...1.', '2.22.223'],
  Breakbeat: ['1--..581', '.31..513', '0..0..0.', '..1..1..', '222.2322'],
  House: ['..1.5.8.', '1-..3.5.', '0.0.0.0.', '..1...1.', '.3.3.3.3'],
}
const families: Partial<Record<keyof typeof grooves, string>> = {
  'Boom bap': 'Hip-hop',
  'Lo-fi': 'Hip-hop',
  Trap: 'Hip-hop',
  'Night pop': 'Pop',
  'Synth pop': 'Pop',
  'City pop': 'Pop',
  'Dance pop': 'Pop',
  'Indie folk': 'Indie',
  'Dream pop': 'Indie',
  Garage: 'Indie',
}
type Piece = [
  id: string,
  title: string,
  genre: keyof typeof grooves,
  bpm: number,
  tonic: number,
  scale: keyof typeof scales,
  changes: string,
  verse: string,
  chorus: string,
]

// prettier-ignore
const pieces: Piece[] = [
  ['afterglow', 'Afterglow FM', 'Night pop', 106, 60, 'minor', '16456175',
    '5--3458- A--86-5. 4-6.864- 5---32--', '8-9-A-C- B--A835. 9-7.597- 5--75432'],
  ['satellite', 'Satellite Arcade', 'Disco', 124, 62, 'mix', '17414561',
    '3.58.5-3 7-57.9-7 6.B6.4-6 8---5.31', 'B-A86-4. 5.79.7-5 A-68.C-A 8--.3532'],
  ['slowglass', 'Slow Glass', 'Slow jam', 74, 65, 'major', '16452541',
    '3---2-15 6--.8-65 4-3-6-8- 7---5.2.', '6--54-29 7--.59-- B--A8-6- 8-----5.'],
  ['redline', 'Redline Motel', 'Rock', 146, 57, 'dorian', '14177451',
    '1-115.31 4-446.54 1-135-53 2-7-5.32', '7-79.7-5 6-68.B-8 9-75.235 8---..53'],
  ['orchids', 'Paper Orchids', 'Bossa nova', 98, 60, 'major', '12516451',
    '.3-5-8.5 6-.429-8 .7-9-5.3 2-1---..', '8-65.38- 6-.48-6. 7-59.7-6 5-3-1-..'],
  ['saffron', 'Saffron Shuffle', 'Funk', 112, 63, 'dorian', '11457141',
    '1.3.5-81 .5.835-. 64.6.864 .5-79.75', '7-..9795 8.A5.3-5 4.6B.68. 5-3.1-..'],
  ['tidepool', 'Tidepool', 'Breakbeat', 134, 59, 'minor', '61756145',
    '6--81.36 .5.35-8- 7.979-5. 2---.345', 'A-86.8-A C--A8.53 B86.4-68 9--75-..'],
  ['horizon', 'Amber Horizon', 'House', 120, 61, 'major', '15644125',
    '.5.38--. .5.79--. .6.8A-8- 6---43-2', '4-68.B-8 5-38.A-8 6-42.6-9 7---5-32'],
  ['bluehour', 'Blue Hour Train', 'Night pop', 94, 62, 'dorian', '14731647',
    '8---.535 6-48.64. 7---.597 5-3.5-..', 'A--98-.5 6-8-A-C- B-86-4.6 7---9-75'],
  ['mirrorball', 'Mirrorball Run', 'Disco', 132, 58, 'minor', '16374175',
    '.3.5.8A8 .6.8.A86 .5.7.A75 7-57.9-7', 'B.86.468 C-8A.835 9.75.279 7---5.32'],
  ['vinyl', 'Vinyl Rain', 'Slow jam', 80, 63, 'mix', '17415471',
    '5---.3-2 7--59--- 8-6--4.3 5---1---', '9---75.7 6-4.6-8- 9--.7-5- 3---1-..'],
  ['meteor', 'Meteor Parade', 'Rock', 156, 64, 'minor', '17766145',
    '3-13.553 2-72.557 9-75.279 8---6.35', 'A-8A.AC8 C-8C.CA8 B-A8.646 7---5432'],
  ['veranda', 'Sunlit Veranda', 'Bossa nova', 104, 62, 'mix', '41472511',
    '6-8.6-43 .5-8--.5 4-6.8-64 .7-5--.3', '2.469-64 .5-79-7. 8.53.5-8 A-8---..'],
  ['sidewalk', 'Sidewalk Brass', 'Funk', 118, 57, 'major', '16452511',
    '5.35.8.5 .6-8A865 4.6.86.4 5-..2325', '9-6.42.6 7.59.7-5 8.AC.853 .1--..35'],
  ['pulse', 'Pulse Reactor', 'Breakbeat', 162, 60, 'dorian', '11477641',
    '1.153.51 8.835.83 6.648.64 5-79.7-5', '7.9.7975 6.8.6863 4.6.4642 3---.531'],
  ['poolside', 'Poolside Radio', 'House', 128, 65, 'major', '62514561',
    '6-.38--6 4-.26--4 5-.79-75 8---..53', '6.4.68-B 7.5.79-C 8.6.8A-8 5---31--'],
  ['turntable', 'Velvet Turntable', 'Night pop', 88, 58, 'major', '15364251',
    '1--35-3. 2--57-5. 3--57-9. 8---6---', '4-.68.B- 9-.64.2- 5-.79.C- 8---.531'],
  ['starlift', 'Starlift', 'Disco', 116, 64, 'dorian', '14711465',
    '8.58.53. B.6B.64. 9.79.75. 8---3-5-', '3-58.A.8 4-68.B.8 6-8A.CA8 9---7.52'],
  ['marina', 'Last Boat Home', 'Slow jam', 72, 60, 'minor', '16375461',
    '.3--5-8- 6---.8-6 5--.3-57 2-----..', '7-5--2.5 6-4--3.4 8-6-3-2- 1-----..'],
  ['relay', 'Midnight Relay', 'Rock', 140, 62, 'mix', '11457541',
    '5-3.1.13 5-8.5.35 6-4.6.48 7-5.2.35', '9-997.57 5-557.59 8-886.46 5---3.21'],
  ['citrus', 'Citrus Garden', 'Bossa nova', 90, 59, 'major', '36251451',
    '3-57-.35 .8-6-3.. 4-69-.64 .7-5-2..', '8-5.38-A .6-48-64 5-7.59-7 8---.5-3'],
  ['pocket', 'Pocket Rockets', 'Funk', 108, 60, 'mix', '17414571',
    '.18.5.31 .79.5.27 .46.8.64 .35.1--.', '6.6.84.6 7.7.95.7 9.9.75.7 8---.531'],
  ['lattice', 'Crystal Lattice', 'Breakbeat', 150, 61, 'minor', '14561765',
    '8-53.8-5 4.68.B86 5-79.C-9 A.86.386', 'C.A8.5-8 9.75.2-5 8.63.1-3 5---7-95'],
  ['sunrise', 'Soft Sunrise', 'House', 126, 63, 'dorian', '17141471',
    '1---.358 7--5.27. 3---.58A 8--6.48.', '5.8.A--8 6.8.B--8 7.9.C-97 8-----..'],
  ['stairwell', 'Stairwell Cipher', 'Boom bap', 92, 58, 'dorian', '11747151',
    '1..3.54. 5-13..31 7.57.54. 6--.5.3.', '8-5.3.18 5-8.87.. 7..9.75. 3--.1...'],
  ['press', 'Small Press', 'Boom bap', 86, 60, 'minor', '16371541',
    '.53..135 8-6.8-.. 3.53.1.. 7-.7.5.3', '5.8.5.3. 6.8.A.6. 7.57.95. 8---.531'],
  ['overpass', 'Under the Overpass', 'Boom bap', 98, 62, 'mix', '14711471',
    '3.3..531 ..64.6-4 7-55..7. 1..5.3-.', '8..B.8-5 A6..86.4 9-75.7.. 5.35.1-.'],
  ['ticket', 'Single Ride', 'Boom bap', 95, 57, 'minor', '15164175',
    '18.5.3.. 52.7.... 13.53..1 6-.48-..', '4-686.42 8.53..81 7-97.53. 5.2.5...'],
  ['window', 'Fog on the Window', 'Lo-fi', 76, 63, 'dorian', '14256141',
    '5--.38-. 6--4.3-2 2.4-6--. 7-5---..', '8-.68.6- 5--3..18 6-48--3. 5.3-1---'],
  ['matchbox', 'Matchbox Tape', 'Lo-fi', 82, 61, 'major', '62514325',
    '6-.8.65. 4--2.429 7--..5-2 1--3.853', '6-A-.86. 5-.3.5-7 9-6.42-. 5---..32'],
  ['plaza', 'Closed Plaza', 'Lo-fi', 70, 59, 'minor', '16471451',
    '1---5-3. 6.4-3--. 4---68-. 7..57---', '8--.9.8- 6.46.8-. 5-.79-75 8---.31.'],
  ['subzero', 'Subzero Freight', 'Trap', 142, 57, 'minor', '11651761',
    '1---.1.3 5.53.1.. 6-66..8. 5--2..35', '8..3.8.3 7-.99.75 A-86..46 8--..531'],
  ['magnet', 'Magnet Wire', 'Trap', 132, 60, 'dorian', '14717451',
    '5.1..135 6-4..4.6 7...75.2 3-113...', 'B--9757. 8-68..4. 9.75.25. 8..5.3..'],
  ['warrant', 'Late Fee', 'Trap', 152, 62, 'minor', '17651475',
    '1.1...58 7-.5.27. 6-.464.. 5.3.2-..', '8--.8.35 A-6..486 7--.57.9 5.72.5..'],
  ['cola', 'Cherry Cola', 'Synth pop', 116, 60, 'major', '15644151',
    '3-5.8.53 2-5.7.95 6.8-A-86 4--.68-6', '8-A-86.4 5-8.C-85 7-9.7-52 8---531.'],
  ['loupe', 'Magnified', 'Synth pop', 128, 64, 'mix', '11476451',
    '1.3.58-5 3.5.8A-B 6-48.6-4 7-95.7-5', 'A-CA.86. 8-68.46. 5-79.B-9 8---.5-3'],
  ['ping', 'Call Me Back', 'Synth pop', 112, 57, 'major', '64156415',
    '6.6-.8-5 4.4-.6-3 5.3-1-35 7---..9.', 'A-A8-68. 8-6.46-8 C-85.35. 7--.957.'],
  ['portrait', 'Self Portrait', 'City pop', 106, 62, 'major', '43251451',
    '4.6-8.64 5.7-9.75 4.29--6. 5--7.9-5', '8.53.58A 8-46..68 9--57.95 3-58--.5'],
  ['terrace', 'Terrace Lights', 'City pop', 99, 65, 'mix', '14712541',
    '5--.8A8. 6-4..68. 7-95.79. 8-5-.313', '2.469-64 5-7.B.95 6-4.8684 8---..53'],
  ['kites', 'Kites on Fifth', 'City pop', 121, 61, 'dorian', '16254151',
    '8-531.35 6-A86..8 9-64..2. 5--.7.59', '6.8.6-48 8.A.8-53 7.9.B-95 8-53.1-.'],
  ['spotlight', 'Borrowed Spotlight', 'Dance pop', 124, 59, 'major', '41566451',
    '4-46.868 5-58.A85 7-79.B97 6-68.A86', 'A-.86.48 B-975.7. 9-.75.25 8-8-53-1'],
  ['hourglass', 'Hourglass Hearts', 'Dance pop', 130, 62, 'minor', '16756175',
    '1.35.83. 6.48.A8. 7.59.B9. 5..72.57', '8-A-CA8. 5.8.A85. 7-9-B97. 5--..753'],
  ['relayrace', 'Relay Race', 'Dance pop', 134, 57, 'mix', '17414561',
    '5-53.5.8 7-75.7.9 6-64.6.8 8--.53-5', 'B.86.48. C.97.59. A.86.4.6 8-5-3-1.'],
  ['lavender', 'Lavender Line', 'Dance pop', 118, 63, 'major', '15645141',
    '5.8-5.35 5.9-7.57 6.A-8.68 4.8-6.46', '7--59.75 8--5A.85 6.8.A-64 5-8--.53'],
  ['oak', 'Oak and Thread', 'Indie folk', 96, 60, 'major', '14156251',
    '1-35-3.1 4-68-6.4 5-31-35. 2-57-52.', '6--4865. 4--29.64 5-79-752 1-----35'],
  ['heron', 'Blue Heron', 'Indie folk', 88, 62, 'dorian', '17141451',
    '5--.3153 2-.57.52 1--.3585 4-.68.64', '8-5.35-1 6-8.64-2 7-9.75-3 5---1-..'],
  ['letter', 'Open Letter', 'Indie folk', 110, 65, 'mix', '15411471',
    '3.15.3-1 2.57.5-2 4.68.6-4 8---531.', '1.35-8-5 4.68-A-8 7-59-7.5 3-51----'],
  ['seaglass', 'Sea Glass', 'Dream pop', 80, 58, 'major', '47161451',
    '4---6-8. 7---5.2. 3--5.8-. 6--48---', '8----.53 A---8.64 9---75-2 8-----5.'],
  ['violet', 'Violet Static', 'Dream pop', 94, 61, 'minor', '16451741',
    '5--8.A8- 6--4.68- 4--6.864 5-7.959-', '8-5.3--1 7--5..79 8-6.4--6 8---5.31'],
  ['border', 'Paper Borders', 'Dream pop', 102, 63, 'dorian', '14736145',
    '8--..538 6--..468 7.5-9--7 5.3-7--5', '6-8-A..8 5-8-C..8 6--4.864 7---5.32'],
  ['copper', 'Copper Sky', 'Garage', 145, 57, 'minor', '11174151',
    '113.51.3 115.81.5 113.53.1 775.97.5', '4-646.8. 1-313.5. 5-757.9. 8---5.31'],
  ['attic', 'Attic Antenna', 'Garage', 152, 64, 'mix', '14176451',
    '5.313.5. 6.424.6. 5.313.8. 7.525.7.', '6.68.A86 4.46.864 5.57.975 8--53-1.'],
  ['concrete', 'Concrete Roses', 'Garage', 136, 60, 'dorian', '14711471',
    '1.135.31 4.468.64 7.759.75 1..53-1.', '8.853-58 6.648-46 9.975-79 8--.53.1'],
  ['polaroid', 'Rooftop Film', 'Garage', 158, 62, 'major', '15646145',
    '3.553.81 2.552.75 6.886.A8 4.664.86', 'A-8.6.48 8-5.3.58 6-4.6.86 7--.5925'],
]

function compose([id, title, genre, bpm, tonic, mode, changes, verse, chorus]: Piece): Song {
  const notes: Array<Song['notes'][number]> = []
  const scale = scales[mode]
  const pitch = (degree: number) => tonic + scale[(degree - 1) % 7] + Math.floor((degree - 1) / 7) * 12
  const bars = [...verse.split(' '), ...chorus.split(' ')]
  const [bass, guitar, kick, snare, hats] = grooves[genre]
  // Two 16-bar sections. Bring the chorus back over a sparse breakdown,
  // build the band back up through the verse, then resolve on the tonic.
  const swing = genre === 'Boom bap' ? 0.075 : genre === 'Lo-fi' ? 0.1 : 0
  const sections = [0, 0, 4, 4, 4, 0, 4, 0]
  sections.forEach((phrase, section) => {
    for (let bar = 0; bar < 4; bar++) {
      const i = phrase + bar
      const root = Number(changes[i])
      const start = (section * 4 + bar) * 4
      function line(pattern: string, part: number, toMidi: (degree: number) => number) {
        for (let k = 0; k < pattern.length; k++) {
          if (pattern[k] === '.' || pattern[k] === '-') continue
          let end = k + 1
          while (pattern[end] === '-') end++
          const offset = k % 2 ? swing : 0
          const duration = (end - k) / 2 + (end % 2 ? swing : 0) - offset
          notes.push([start + k / 2 + offset, toMidi(parseInt(pattern[k], 16)), duration, part])
        }
      }
      if (section === 7 && bar === 3) {
        notes.push([start, tonic + 12, 4, 0], [start, tonic - 24, 4, 1], [start, 6, 1, 3])
        line('1.358---', 2, (n) => pitch(n) - 12)
        continue
      }
      const turnaround = bar === 3 && (section === 1 || section === 5)
      line(turnaround ? '1-358-53' : bars[i], 0, (n) =>
        turnaround ? pitch(root + n - 1) : pitch(n) + (section === 4 ? -12 : 0),
      )
      line(section === 4 ? '1-------' : bass, 1, (n) => pitch(root + n - 1) - 24)
      line(section === 6 ? '13583531' : guitar, 2, (n) => pitch(root + n - 1) - 12)
      const drum = (n: number) => n
      if (section !== 4) {
        line(kick, 3, drum)
        line(bar === 3 && section % 2 ? '....1451' : snare, 3, drum)
      }
      line(section === 4 ? '..2...2.' : hats, 3, drum)
      if (genre === 'Trap' && section !== 4 && bar % 2 === 1) {
        for (const delay of [2.75, 3.25, 3.75]) notes.push([start + delay, 2, 0.18, 3])
      }
    }
  })
  notes.sort(([a], [b]) => a - b)
  return { id, title, genre: families[genre] ?? genre, composer: genre, bpm, beats: 64, notes }
}

export const originals = pieces.map(compose)
