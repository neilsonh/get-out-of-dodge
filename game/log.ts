import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname } from 'node:path'
import type { Readable } from 'node:stream'

export type Note = (source: string, text: string) => void

const MOST = 2_000_000
const KEPT = 500_000
const REPEATS = 5
const LONGEST = 2000
const HOMES = /(?:[a-z]:)?([\\/]+)users\1[^\\/"'<>|:*?\r\n]+/gi
const KEYS = [/MLY\|[\w|.-]+/g, /(access_token=)[^&\s"']+/gi, /(OAuth\s+)[\w|.-]+/g, /(MAPILLARY_TOKEN\s*=\s*)\S+/g]

const forms = (word: string) => [word, word.replaceAll('\\', '\\\\'), word.replaceAll('\\', '/'), encodeURI(word.replaceAll('\\', '/')), encodeURIComponent(word)]

export function clean(text: string, key: string, home = homedir()) {
  let safe = text
  if (key) for (const form of forms(key)) safe = safe.replaceAll(form, '[key]')
  for (const shape of KEYS) safe = safe.replace(shape, (_, kept) => `${typeof kept === 'string' ? kept : ''}[key]`)
  if (home.length > 3) for (const form of forms(home)) safe = safe.replaceAll(form, '~')
  return safe.replace(HOMES, '~')
}

export function openLog(file: string, key: () => string, home = homedir()): Note {
  const times = new Map<string, number>()
  return (source, text) => {
    try {
      const lines = text.split(/\r\n|\r|\n/).filter((line) => {
        const count = (times.get(line) ?? 0) + 1
        times.set(line, count)
        return line.trim() && count <= REPEATS
      })
      if (!lines.length) return
      mkdirSync(dirname(file), { recursive: true })
      if (existsSync(file) && statSync(file).size > MOST) writeFileSync(file, readFileSync(file, 'utf8').slice(-KEPT))
      const now = new Date().toISOString().slice(0, 19)
      const secret = key()
      appendFileSync(file, lines.map((line) => `${now} ${source}: ${clean(line, secret, home).slice(0, LONGEST)}\n`).join(''))
    } catch {
      return
    }
  }
}

export function listen(stream: Readable | null | undefined, hear: (line: string) => void) {
  let heard = ''
  stream?.setEncoding('utf8')
  stream?.on('data', (piece: string) => {
    const lines = (heard + piece).split('\n')
    heard = lines.pop()!
    lines.forEach(hear)
  })
  stream?.on('end', () => heard && hear(heard))
}
