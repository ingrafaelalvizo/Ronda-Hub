import { game } from '../common/manifest'
const info = {
  tag: 'Crew simulator',
  description:
    'Pilot a jet to tropical islands, a snowy fjord or a harbor skyline. Watch the radar, handle system alerts and serve passengers. Before takeoff, open Airline to design a livery or grow your fleet.',
  controls:
    'T take off, W/S thrust, arrows fly, Q/E rudder, B brake, P director, R level, [ ] trim. I anti-ice, M route map. Drag thrust and horizon, tap radar to zoom. C exterior or return, V cabin or return. Walk with WASD, drag to look, R turn around, E help, B buckle, Q overhead bin, F sit. Hold Space to brace. Cook at rear left.',
  duration: '4–15 min',
}
export default game(
  'vuelo',
  'Flight Crew',
  1,
  8,
  info,
  info,
  {
    route: ['Flight plan', 'express|Island hop · 4 min', 'regional|Regional · 13 min', 'free|Free flight'],
    destination: [
      'Destination',
      'lagoon|Coral Bay · islands',
      'alpine|Sierra Fjord · mountains',
      'harbor|Port Luma · skyline',
    ],
    time: ['Departure', 'day|Daylight', 'dusk|Sunset to night', 'night|Night to dawn'],
    weather: [
      'Weather',
      'random|Random forecast',
      'clear|Clear',
      'cloud|Cloudy',
      'wind|Crosswind',
      'storm|Storm fronts · icing',
    ],
    incident: [
      'Incident',
      'random|Random emergencies',
      'cargo|Cargo alert',
      'radio|Radio outage',
      'fuel|Fuel leak',
      'sensor|Sensor fault',
      'none|None',
    ],
  },
  '3d collaboration',
)
