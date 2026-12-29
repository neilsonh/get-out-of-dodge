import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app } from 'electron'
import { choose, ENTRY, type Edition } from '../game/renew.ts'

if (process.env.DODGE_DATA) app.setPath('userData', join(process.env.DODGE_DATA, 'window'))
const data = process.env.DODGE_DATA ?? join(app.getPath('userData'), 'game')
const own = JSON.parse(readFileSync(join(import.meta.dirname, 'package.json'), 'utf8')) as Edition
const program = join(process.resourcesPath, 'program')

if (!app.requestSingleInstanceLock()) app.exit()
else {
  let found: ReturnType<typeof choose> = null
  try {
    found = choose(data, own)
  } catch {
    found = null
  }
  process.env.DODGE_LAYER = found?.folder ?? program
  process.env.DODGE_EDITION = JSON.stringify(found?.edition ?? { version: own.version, base: own.base })
  await import(pathToFileURL(join(process.env.DODGE_LAYER, ENTRY)).href)
}
