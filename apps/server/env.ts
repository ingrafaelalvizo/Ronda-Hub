import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const allowed = (name: string) =>
  name.startsWith('RONDA_') || ['APP_ORIGIN', 'GOOGLE_APPLICATION_CREDENTIALS'].includes(name)
// Only the real entry points call this. Variables that are already set always win, and tests never read files.
export function loadEnvFiles(files = ['.env.local', '.env.firebase.local'], env = process.env) {
  for (const file of files) {
    if (!existsSync(file)) continue
    for (const [name, value] of Object.entries(parseEnv(readFileSync(file, 'utf8'))))
      if (allowed(name) && env[name] === undefined && value) env[name] = value
  }
}
