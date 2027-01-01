import { createRequire } from 'node:module'
import { resolve } from 'node:path'
const sharp = createRequire(resolve('tests/encode-gallery.mjs'))('sharp')
const [dir, ...items] = process.argv.slice(2)
for (const it of items) {
  const [id, file, x = '170'] = it.split('=')
  const src = sharp(dir + '/' + file)
  await src.clone().extract({ left: 0, top: 58, width: 1366, height: 710 }).resize({ width: 1200 }).jpeg({ quality: 87 }).toFile('apps/web/public/' + id + '.jpg')
  await src.clone().extract({ left: +x, top: 58, width: 1010, height: 706 }).resize(916, 640).webp({ quality: 88 }).toFile('apps/web/public/covers/' + id + '.webp')
}
