import base from '../../../playwright.config'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
// Specs that start their own server must use the same private build.
process.env.E2E_SITE ||= '.tmp/site'
const port = Number(process.env.E2E_PORT), url = 'http://127.0.0.1:' + port
const tsx = pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href
export default {
  ...base, testDir: resolve('tests/e2e'), outputDir: resolve('.tmp/e2e-' + port), reporter: 'line',
  use: { ...base.use, baseURL: url },
  webServer: { ...(base.webServer as object), command: `node --import ${tsx} "${resolve('apps/server/index.ts')}"`, cwd: resolve(process.env.E2E_SITE || '.tmp/site'), url: url + '/health',
    env: { PORT: String(port), HOST: '127.0.0.1', DATA_DIR: 'e2e-db-' + port + '-' + Date.now(), APP_ORIGIN: url } },
}
