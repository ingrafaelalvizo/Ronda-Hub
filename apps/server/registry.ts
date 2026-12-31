import studio16 from '../../games/studio16/server'
import quinta from '../../games/fifth-line/server'
import galaxykeepers from '../../games/galaxykeepers/server'
import tinta from '../../games/tinta/server'
import vuelo from '../../games/vuelo/server'
import costa from '../../games/costa/server'
import hackathon from '../../games/hackathon/server'
import pista from '../../games/pista/server'
import cielo from '../../games/cielo/server'
import mareas from '../../games/mareas/server'
import cabina from '../../games/cabina/server'
import pulso from '../../games/pulso/server'
import distrito from '../../games/distrito/server'
import pacto from '../../games/pacto/server'
import paradox from '../../games/paradox/server'
import aleta from '../../games/aleta/server'

import borough from '../../games/borough/server'
import spectrum from '../../games/spectrum/server'
import blackjack from '../../games/blackjack/server'
import ocean from '../../games/ocean/server'
import mechanic from '../../games/mechanic/server'
import hospital from '../../games/hospital/server'
import type { GameContext, GameServer } from '../../packages/game-sdk'
export const modules = new Map<string, (context: GameContext) => GameServer>([
  ['studio16', studio16],
  ['fifth-line', quinta],
  ['galaxykeepers', galaxykeepers],
  ['tinta', tinta],
  ['vuelo', vuelo],
  ['costa', costa],
  ['hackathon', hackathon],
  ['pista', pista],
  ['cielo', cielo],
  ['mareas', mareas],
  ['cabina', cabina],
  ['pulso', pulso],
  ['distrito', distrito],
  ['pacto', pacto],
  ['paradox', paradox],
  ['aleta', aleta],
  ['borough', borough],
  ['spectrum', spectrum],
  ['blackjack', blackjack],
  ['ocean', ocean],
  ['mechanic', mechanic],
  ['hospital', hospital],
])
