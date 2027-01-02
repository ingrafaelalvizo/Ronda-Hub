// What a player can do at each place, in the same words, colours and signs on walls, floors and screens.
import type { SpotKind } from './data'

export type Service = { label: string; color: string; icon: string; what: string } // icon: a lucide icon name
export const services: Partial<Record<SpotKind, Service>> & Record<'hangar' | 'jobs' | 'shop', Service> = {
  hangar: {
    label: 'SHIPS',
    color: '#4f9dff',
    icon: 'rocket',
    what: 'Choose the ship that waits on your pad',
  },
  shipyard: { label: 'SHIPYARD', color: '#4f9dff', icon: 'wrench', what: 'Buy, paint and upgrade ships' },
  exit: { label: 'BOARDING', color: '#8fc6ff', icon: 'log-in', what: 'Call your ship and step aboard' },
  jobs: { label: 'MISSIONS', color: '#ffc02e', icon: 'target', what: 'Take work for you and your crew' },
  shop: { label: 'OUTFITTER', color: '#ff6a34', icon: 'crosshair', what: 'Buy gear and train your skills' },
  wardrobe: {
    label: 'WARDROBE',
    color: '#b286ff',
    icon: 'shirt',
    what: 'Change your armor, colors and face',
  },
  medbay: { label: 'CLINIC', color: '#3dffb4', icon: 'cross', what: 'Get patched up for free' },
  bar: { label: 'CANTINA', color: '#ff5fa2', icon: 'martini', what: 'Order a drink and rest' },
  stage: { label: 'MUSIC', color: '#ff5fa2', icon: 'music', what: 'Listen and dance' },
  arcade: { label: 'GAMES', color: '#c8ff4a', icon: 'gamepad-2', what: 'Play a round of hologram chess' },
  map: { label: 'STAR MAP', color: '#4ff0ff', icon: 'map', what: 'Look at the war across six worlds' },
  buyer: { label: 'TRADER', color: '#e8dcc0', icon: 'coins', what: 'Sell cargo, no questions asked' },
  // Aboard a ship
  pilot: { label: 'HELM', color: '#4f9dff', icon: 'rocket', what: 'Fly the ship' },
  gunner: { label: 'TURRET', color: '#ff6a34', icon: 'crosshair', what: 'Man the gun' },
  engine: { label: 'ENGINES', color: '#ffc02e', icon: 'wrench', what: 'Repair the hull' },
  brig: { label: 'BRIG', color: '#ff4a3a', icon: 'lock', what: 'Lock up prisoners' },
  hold: { label: 'CARGO', color: '#e8dcc0', icon: 'package', what: 'See what you carry' },
  bunk: { label: 'BUNKS', color: '#3dffb4', icon: 'bed', what: 'Rest until you feel better' },
}
