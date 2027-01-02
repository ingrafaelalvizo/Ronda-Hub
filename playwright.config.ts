import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const port = 3458,
  url = 'http://127.0.0.1:' + port
const hasChrome =
  process.platform === 'win32' &&
  existsSync((process.env.ProgramFiles || '') + '/Google/Chrome/Application/chrome.exe')
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 300000,
  expect: { timeout: 12000 },
  use: {
    baseURL: url,
    browserName: 'chromium',
    channel: process.env.BROWSER_CHANNEL || (hasChrome ? 'chrome' : undefined),
    launchOptions: {
      args: [
        '--enable-unsafe-swiftshader',
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
    },
    viewport: { width: 1366, height: 768 },
    screenshot: 'only-on-failure',
    actionTimeout: 15000,
  },
  webServer: {
    command: 'node --import tsx apps/server/index.ts',
    url: url + '/health',
    env: {
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: '.tmp/test-db-' + Date.now(),
      APP_ORIGIN: url,
      RONDA_FIREBASE_ENABLED: '0',
    },
    stdout: 'pipe',
    timeout: 60000,
  },
})
