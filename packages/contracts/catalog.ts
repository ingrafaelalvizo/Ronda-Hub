import studio16 from '../../games/studio16/manifest'
import quinta from '../../games/fifth-line/manifest'
import galaxykeepers from '../../games/galaxykeepers/manifest'
import beyonders from '../../games/beyonders/manifest'
import tinta from '../../games/tinta/manifest'
import vuelo from '../../games/vuelo/manifest'
import costa from '../../games/costa/manifest'
import hackathon from '../../games/hackathon/manifest'
import pista from '../../games/pista/manifest'
import cielo from '../../games/cielo/manifest'
import mareas from '../../games/mareas/manifest'
import cabina from '../../games/cabina/manifest'
import pulso from '../../games/pulso/manifest'
import distrito from '../../games/distrito/manifest'
import pacto from '../../games/pacto/manifest'
import paradox from '../../games/paradox/manifest'
import aleta from '../../games/aleta/manifest'

import borough from '../../games/borough/manifest'
import spectrum from '../../games/spectrum/manifest'
import blackjack from '../../games/blackjack/manifest'
import poker from '../../games/poker/manifest'
import roulette from '../../games/roulette/manifest'
import plinko from '../../games/plinko/manifest'
import ocean from '../../games/ocean/manifest'
import cavern from '../../games/cavern/manifest'
import mechanic from '../../games/mechanic/manifest'
import hospital from '../../games/hospital/manifest'
import buddy from '../../games/buddy/manifest'
import type { Manifest } from '../game-sdk'
export function catalog(items: Manifest[]) {
  const ids = new Set<string>()
  for (const item of items) {
    if (
      !/^[a-z][a-z0-9-]+$/.test(item.id) ||
      item.protocol !== 1 ||
      ids.has(item.id) ||
      item.max < item.min ||
      item.min < 1 ||
      !item.validate(item.defaults) ||
      !item.es.description ||
      !item.en.description ||
      (item.published && item.integration !== 'native')
    )
      throw new Error('Invalid game manifest ' + item.id)
    ids.add(item.id)
  }
  return items.filter((item) => item.published)
}
export const games: Manifest[] = catalog([
  studio16,
  cavern,
  ocean,
  beyonders,
  galaxykeepers,
  mechanic,
  hospital,
  buddy,
  quinta,
  tinta,
  vuelo,
  costa,
  hackathon,
  pista,
  cielo,
  mareas,
  cabina,
  pulso,
  distrito,
  pacto,
  paradox,
  aleta,
  borough,
  spectrum,
  blackjack,
  poker,
  roulette,
  plinko,
])
export function getGame(id: string) {
  return games.find((g) => g.id === id)
}
