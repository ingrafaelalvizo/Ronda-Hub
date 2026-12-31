import { game } from '../common/manifest'
const info = {
  tag: 'Crew simulator',
  description:
    'Hand-fly a jet from takeoff to touchdown, or start on final approach. Assign a crew, dodge wind shear, clear system alerts and serve passengers. Design a livery and grow your fleet.',
  controls:
    'J hand-fly with auto thrust, T assisted takeoff. Hold ↑ at rotate, release at the target angle. Tap ↑/↓ to adjust path. ←/→ bank, Q/E rudder, G gear, F flaps, Y retry approach, B brake, T reverse after landing. P director or manual, W/S thrust, R level, [ ] trim. I anti-ice, K wipers, M map. C exterior, V cabin. WASD walk, E help, B buckle, Q bin, F sit, Space brace.',
  duration: '1–15 min',
}
export default game(
  'vuelo',
  'Flight Crew',
  1,
  8,
  info,
  info,
  {
    route: [
      'Flight plan',
      'express|Island hop · 4 min',
      'final|Landing school · 1 min',
      'regional|Regional · 13 min',
      'free|Free flight',
    ],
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
      'cloud|Cloudy · coastal fog',
      'wind|Crosswind · wind shear',
      'storm|Thunderstorms · icing',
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
