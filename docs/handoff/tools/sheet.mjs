import { createRequire } from 'node:module'
const require = createRequire(process.cwd() + '/package.json')
const sharp = require('sharp')
const [out, cols, w, h, ...files] = process.argv.slice(2)
const C=+cols,W=+w,H=+h
const tiles = await Promise.all(files.map(async (f,i)=>({input: await sharp(f).resize(W,H,{fit:'contain',background:'#222'}).composite([{input:Buffer.from(`<svg width="${W}" height="24"><rect width="${W}" height="24" fill="#000b"/><text x="6" y="17" font-size="15" fill="#fff" font-family="Arial">${f.split(/[\\/]/).slice(-1)[0]}</text></svg>`),top:0,left:0}]).png().toBuffer(), left:(i%C)*W, top:Math.floor(i/C)*H})))
await sharp({create:{width:C*W,height:Math.ceil(files.length/C)*H,channels:3,background:'#111'}}).composite(tiles).jpeg({quality:85}).toFile(out)
