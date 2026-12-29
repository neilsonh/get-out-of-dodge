import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { KeyState } from './src/key.ts'

const NAME = 'MAPILLARY_TOKEN'
const SHAPE = /^[\w|.-]{10,300}$/
const PHOTO = 'https://graph.mapillary.com/264283282046513?fields=id'
const PATIENCE = 12_000

const rows = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : [])
const named = (row: string) => row.split('=')[0].trim() === NAME

export function readKey(file: string) {
  const row = rows(file).find(named)
  return row?.slice(row.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '') ?? ''
}

export function writeKey(file: string, key: string) {
  const others = rows(file).filter((row) => row.trim() && !named(row))
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, [...others, `${NAME}=${key}`, ''].join('\n'), { mode: 0o600 })
}

export async function checkKey(key: string, ask: typeof fetch = fetch): Promise<KeyState> {
  if (!SHAPE.test(key)) return 'wrong'
  try {
    const { status } = await ask(PHOTO, { headers: { authorization: `OAuth ${key}` }, signal: AbortSignal.timeout(PATIENCE) })
    if (status === 401 || status === 403) return 'wrong'
    return status === 429 || status >= 500 ? 'offline' : 'saved'
  } catch {
    return 'offline'
  }
}
