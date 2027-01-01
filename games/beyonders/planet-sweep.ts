// Tubes that keep their shape when they run straight up: the cross section is framed by the axis the path avoids.
import type { Clay, Finish } from '../galaxykeepers/clay'
import { sweep as raw } from '../galaxykeepers/sculpt'

type V3 = [number, number, number]
const axes: V3[] = [
  [0, 1, 0.01],
  [0, 0.01, 1],
  [1, 0.01, 0],
]
export function sweep(
  clay: Clay,
  points: V3[],
  radii: number[],
  color: number | ((t: number) => number),
  o: Finish & { flat?: number; seg?: number; sub?: number; up?: V3 } = {},
) {
  let up = axes[0],
    least = 9
  for (const a of axes) {
    let most = 0
    for (let i = 1; i < points.length; i++) {
      const [x, y, z] = points[i].map((v, k) => v - points[i - 1][k])
      most = Math.max(most, Math.abs(x * a[0] + y * a[1] + z * a[2]) / (Math.hypot(x, y, z) || 1))
    }
    if (most < 0.86) {
      up = a
      break
    }
    if (most < least) [least, up] = [most, a]
  }
  raw(clay, points, radii, color, { up, ...o })
}
