// Prepare the hub's optimized WebP thumbnails and large detail views from actual gameplay.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
const root = 'apps/web/public/'
await mkdir(root + 'covers', { recursive: true })
const eng = '.tmp/gallery/'
for (const id of process.argv.slice(2)) {
  const lab = ['pista', 'pulso', 'hackathon', 'paradox'].includes(id)
  const prefix = lab
    ? eng + id + (id === 'pista' ? '' : '-run')
    : (process.env.GALLERY || '.tmp/gallery') + '/' + id
  const capture = process.env.CAPTURE
  await sharp(capture || prefix + '.jpg')
    .resize({ width: 1200, withoutEnlargement: true })
    .jpeg({ quality: 87 })
    .toFile(root + id + '.jpg')
  const scene = sharp(capture || prefix + (lab ? '.jpg' : '-scene.png'))
  if (id === 'pacto') scene.extract({ left: 0, top: 80, width: 978, height: 572 })
  else if (lab) scene.extract({ left: 0, top: 48, width: 998, height: 562 })
  else {
    const boxes = {
      vuelo: [355, 262, 650, 407],
      cielo: [360, 260, 682, 371],
      costa: [292, 260, 789, 453],
      mareas: [272, 45, 822, 508],
      aleta: [383, 202, 809, 503],
      distrito: [245, 170, 880, 532],
    }
    if (boxes[id]) {
      const [left, top, width, height] = boxes[id]
      scene.extract({ left, top, width, height })
    }
  }
  await scene
    .resize(916, 640, { fit: 'cover' })
    .webp({ quality: 88 })
    .toFile(root + 'covers/' + id + '.webp')
}
