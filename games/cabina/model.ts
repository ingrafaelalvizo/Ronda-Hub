export const scripts = [
  {
    name: 'Lunar Mail',
    year: 'Cloud Station',
    actors: ['Bruna', 'Timo'],
    lines: [
      ['Another moon delivery?', 'We lost the planet!', 'Is that a giant cheese?'],
      ['The address says “second crater.”', 'Can I borrow your helmet?', 'It’s our last stop!'],
      ['What if nobody’s home?', 'We’re out of cookies.', 'Everything’s upside down.'],
      ['We’ll ring the bell with a meteorite.', 'A secret tunnel awaits.', 'We’re being followed!'],
      ['The package is moving!', 'Why does it smell like coffee?', 'Did you order a hundred balloons?'],
      ['Happy birthday, captain!', 'My breakfast is here!', 'I told you it was a cat.'],
    ],
  },
  {
    name: 'Reef Café',
    year: 'Coral Sea',
    actors: ['Mint', 'Mr. Salt'],
    lines: [
      ['A table for two, please!', 'Any dry tables?', 'I found a pearl!'],
      ['Still or sparkling?', 'We just closed.', 'It’s soup Tuesday!'],
      ['Two coffees and a submarine.', 'Do you take stars?', 'There’s a wave in my cup.'],
      ['The chef lost the recipe.', 'Would you like a towel?', 'That cup is my home!'],
      ['I think the menu swam away.', 'Why’s the floor shaking?', 'Whale incoming!'],
      ['Check please, before high tide!', 'Everybody dance!', 'Breakfast is on the house.'],
    ],
  },
  {
    name: 'The Midnight Local',
    year: 'Platform thirteen',
    actors: ['Inspector', 'Wisp'],
    lines: [
      ['Tickets, please. Even ghosts need tickets.', 'Have we met before?', 'Why is the train floating?'],
      ['I left mine in my other body.', 'The printer got scared.', 'I ate it.'],
      ['And that enormous suitcase?', 'Then you’ll have to walk.', 'Very suspicious.'],
      ['It’s full of unfinished business.', 'I packed the fog.', 'That’s my lawyer.'],
      ['It’s ticking!', 'Last stop, forever!', 'Why does it have eyes?'],
      ['Oh good. My heart still works.', 'It’s alive. Lucky thing.', 'Boo!'],
    ],
  },
  {
    name: 'High Noon Pie',
    year: 'The custard frontier',
    actors: ['Prickle', 'Sheriff Bun'],
    lines: [
      ['This town ain’t big enough for two bakers.', 'You’re late, cupcake.', 'Hand over the dough.'],
      ['Draw!', 'Step away from the pie.', 'I brought a fork.'],
      ['Is that a whisk in your holster?', 'My crust never misses.', 'Wait, I forgot my glasses.'],
      ['Whipped cream at ten paces.', 'I challenge you to brunch.', 'Duck!'],
      ['Here comes the filling!', 'This is my jam!', 'We’ve been ambushed!'],
      ['Same time tomorrow?', 'You win by a slice.', 'I quit. I’m a salad now.'],
    ],
  },
  {
    name: 'Kettle Quest',
    year: 'Mosswood',
    actors: ['Fern', 'Ember'],
    lines: [
      ['The prophecy said a dragon would come.', 'Did you bring biscuits?', 'The stars are boiling.'],
      ['I’m here for the tea.', 'Who summoned me?', 'I’m actually a lizard.'],
      ['One tiny breath should do it.', 'No sugar for you.', 'My spell needs a spark.'],
      ['I feel a sneeze coming on.', 'Stand back!', 'Just a little flame.'],
      ['That was my entire kitchen.', 'The kettle is flying!', 'Now what?'],
      ['I’ll put the rain on.', 'Tea for two clouds.', 'I prefer it iced.'],
    ],
  },
  {
    name: 'Disco 404',
    year: 'Neon arcade',
    actors: ['Bit', 'Boogie'],
    lines: [
      ['Dance floor offline. Please reboot.', 'I forgot my moves.', 'The bass is missing!'],
      ['Have you tried turning yourself around?', 'Insert one more coin.', 'I can fix it.'],
      ['My left foot is downloading.', 'That’s the wrong wire!', 'Do you hear that?'],
      ['Try the big pink button.', 'Prepare for maximum funk.', 'Everybody freeze!'],
      ['My feet are doing taxes!', 'That’s a lot of lasers.', 'I can’t stop!'],
      ['Finally. A working disco calculator.', 'We made the high score!', 'Next level!'],
    ],
  },
]
export const modes = ['Story', 'Improv', 'Caption battle', 'Blind dub']
export const moods = [
  'Whisper a terrible secret',
  'Sell it like an infomercial',
  'Argue with a sock puppet',
  'You just won the lottery',
  'You’re stuck in slow motion',
  'Hide a fit of giggles',
]
export const tracks = ['Quiet', 'Moon jazz', 'Adventure', 'Arcade']
export const pads = ['Pop', 'Bells', 'Zap', 'Drum']
export const duration = 5000
export const lines = 6
export const rate = 16000
export type Line = { owner: string; version: number; caption: string; voiced: boolean }
export type Film = {
  phase: 'edit' | 'screen' | 'vote'
  host: string
  cast: string[]
  lines: Line[]
  start: number
  until: number
  ready: string[]
  selected?: number
  privateRoom: boolean
  votes: number[]
  recording: string[]
  track: number
  mood?: string
  pads: number[]
  roles: number[]
  cheers: number[]
  ownEnding?: number
}
