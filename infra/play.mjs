import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { isIPv4 } from 'node:net'
import { resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { data, readPid, running, root } from './process.mjs'

const windows = process.platform === 'win32'
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 3210)
const url = 'http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + port
const log = resolve(data, 'server.log')

function checkVersion() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 15))
    throw Error('Install Node.js 22.15 or newer. Node.js 24 is recommended.')
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !(isIPv4(host) || host === 'localhost'))
    throw Error('Enter a numeric port and a local IPv4 address or localhost.')
}
function packageManager() {
  // Only constant commands go to cmd.exe. Paths are passed as cwd.
  for (const candidate of ['pnpm', 'corepack']) {
    const command = (args, stdio) =>
      spawnSync(
        windows ? 'cmd.exe' : candidate,
        [
          ...(windows ? ['/d', '/c', candidate + '.cmd'] : []),
          ...(candidate === 'corepack' ? ['pnpm'] : []),
          ...args,
        ],
        {
          cwd: root,
          stdio,
          windowsHide: true,
          encoding: 'utf8',
          env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
        },
      )
    if (command(['--version'], 'pipe').status === 0)
      return (args) => {
        if (command(args, 'inherit').status !== 0) throw Error('Could not run pnpm ' + args.join(' ') + '.')
      }
  }
  throw Error('Install pnpm with npm install -g pnpm@10.32.1 and reopen Play.')
}
function needsInstall() {
  const lock = 'node_modules/.pnpm/lock.yaml'
  if (!existsSync(lock) || !readFileSync(lock).equals(readFileSync('pnpm-lock.yaml'))) return true
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some(
    (dep) => !existsSync(resolve('node_modules', dep, 'package.json')),
  )
}
function newer(path, stamp) {
  const stat = statSync(path)
  if (stat.isFile()) return stat.mtimeMs > stamp
  return readdirSync(path, { withFileTypes: true }).some((item) => {
    if (item.name.startsWith('.') || item.name === 'node_modules' || item.isSymbolicLink()) return false
    if (
      item.isFile() &&
      (!/\.(?:ts|tsx|css|js|json|html|glsl|woff2?|png|jpe?g|webp|svg|wav|ogg|mp3|flac|bin|wasm)$/i.test(
        item.name,
      ) ||
        /\.test\.ts$/.test(item.name))
    )
      return false
    return newer(resolve(path, item.name), stamp)
  })
}
function needsBuild() {
  if (!existsSync('dist/index.html') || !existsSync('dist/assets')) return true
  const stamp = statSync('dist/index.html').mtimeMs
  return ['apps/web', 'games', 'packages', 'vite.config.ts', 'package.json', 'pnpm-lock.yaml'].some((path) =>
    newer(path, stamp),
  )
}
async function healthy() {
  try {
    const res = await fetch(url + '/health', { signal: AbortSignal.timeout(1000) })
    const reply = await res.json()
    return reply.ok && reply.service === 'ronda' && reply.protocol === 1
  } catch {
    return false
  }
}
async function start() {
  mkdirSync(data, { recursive: true })
  const fd = openSync(log, 'a')
  let error
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/server/index.ts'], {
    cwd: root,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', fd, fd],
  })
  child.on('error', (e) => {
    error = e
  })
  child.unref()
  closeSync(fd)
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (error) throw error
    if (child.exitCode !== null || child.signalCode) break
    if (child.pid && readPid() === child.pid && (await healthy())) return
    await pause(250)
  }
  throw Error('Ronda could not start. Check the port, permissions and ' + log)
}
async function play() {
  checkVersion()
  const lan = process.argv.includes('--lan')
  const serving = !lan && (await healthy())
  if (serving && !running(readPid()))
    throw Error('Another instance of Ronda is running at ' + url + '. Choose another PORT.')
  if (!serving) {
    if (!lan && running(readPid('db.pid')))
      throw Error('The database is busy. Wait until startup finishes or run pnpm stop.')
    const pnpm = packageManager()
    const install = needsInstall()
    if (install) {
      console.log('Installing dependencies…')
      pnpm(['install', '--frozen-lockfile'])
    }
    if (install || needsBuild()) {
      console.log('Building the games…')
      pnpm(['build'])
    }
    console.log('Starting Ronda…')
    if (lan) {
      const server = spawnSync(process.execPath, ['--import', 'tsx', 'apps/server/lan.ts'], {
        cwd: root,
        stdio: 'inherit',
      })
      if (server.error) throw server.error
      process.exitCode = server.status ?? 1
      return
    }
    await start()
  } else if (needsBuild()) console.log('Local files changed. Run pnpm stop and restart to apply updates.')
  console.log('Ronda is ready at ' + url + '. Run pnpm stop to close the server.')
  if (!process.argv.includes('--no-open')) {
    const open = spawn(
      windows ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open',
      [url],
      { detached: true, windowsHide: true, stdio: 'ignore' },
    )
    open.on('error', () => console.error('Open ' + url + ' in your browser.'))
    open.unref()
  }
}
play().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
