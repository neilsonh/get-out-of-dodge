import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { Note } from './log.ts'
import type { Renewal } from './src/renewal.ts'

export const ENTRY = 'main.mjs'
const SOURCE = 'https://github.com/neilsonh/get-out-of-dodge/releases'
const [LIST, PACK, CURRENT, TRYING] = ['update.json', 'update.pack', 'current.json', 'trying.json']
const VERSION = /^\d+\.\d+\.\d+$/
const PART = /^(?!\.)[\w. -]+$/
const [CHANCES, GAP, HANDS] = [2, 65536, 4]
const [ASKING, FETCHING] = [15_000, 600_000]
const STUBBORN = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }

export interface Edition {
  version: string
  base: number
}

export interface List extends Edition {
  files: Record<string, [sum: string, from: number, size: number]>
}

const updates = (data: string) => join(data, 'updates')
const sum = (content: Uint8Array) => createHash('sha256').update(content).digest('hex')

function look<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}

export function newer(one: string, other: string) {
  const [a, b] = [one, other].map((version) => version.split('.').map(Number))
  const at = a.findIndex((part, i) => part !== b[i])
  return at >= 0 && a[at] > b[at]
}

export function choose(data: string, own: Edition): { folder: string; edition: Edition } | null {
  const place = updates(data)
  const current = look<Edition>(join(place, CURRENT))
  const usable = current && VERSION.test(current.version) && current.base === own.base && newer(current.version, own.version) && existsSync(join(place, current.version, ENTRY))
  const trying = look<{ version: string; times: number }>(join(place, TRYING))
  const times = usable && trying?.version === current.version ? trying.times : 0
  if (!usable || times >= CHANCES) {
    rmSync(place, STUBBORN)
    return null
  }
  writeFileSync(join(place, TRYING), JSON.stringify({ version: current.version, times: times + 1 }))
  for (const name of readdirSync(place)) if (![CURRENT, TRYING, current.version].includes(name)) rmSync(join(place, name), STUBBORN)
  return { folder: join(place, current.version), edition: current }
}

export const settled = (data: string) => rmSync(join(updates(data), TRYING), { force: true })

export function spans(wanted: [path: string, from: number, size: number][]) {
  const found: { from: number; to: number; files: typeof wanted }[] = []
  for (const file of [...wanted].sort((a, b) => a[1] - b[1])) {
    const last = found.at(-1)
    if (last && file[1] - last.to < GAP) {
      last.to = Math.max(last.to, file[1] + file[2])
      last.files.push(file)
    } else found.push({ from: file[1], to: file[1] + file[2], files: [file] })
  }
  return found
}

function sound(list: List | null): list is List {
  return Boolean(
    list && VERSION.test(list.version) && Number.isInteger(list.base) && list.files?.[ENTRY] &&
      Object.entries(list.files).every(([path, [, from, size]]) => path.split('/').every((part) => PART.test(part)) && from >= 0 && size >= 0),
  )
}

export function openRenewal({ data, folder, own, note, again, source = SOURCE, ask = fetch }: { data: string; folder: string; own: Edition; note: Note; again: () => void; source?: string; ask?: typeof fetch }) {
  let state: Renewal = { stage: 'none' }
  let list: List | null = null

  async function check() {
    const reply = await ask(`${source}/latest/download/${LIST}`, { signal: AbortSignal.timeout(ASKING) })
    if (!reply.ok) return
    const found = (await reply.json()) as List
    if (!sound(found) || !newer(found.version, own.version)) return
    list = found
    state = { stage: found.base === own.base ? 'ready' : 'whole', version: found.version }
  }

  async function fetched(version: string, from: number, to: number) {
    const reply = await ask(`${source}/download/v${version}/${PACK}`, { headers: { range: `bytes=${from}-${to - 1}` }, signal: AbortSignal.timeout(FETCHING) })
    if (reply.status !== 206) throw new Error(`update answered ${reply.status}`)
    return new Uint8Array(await reply.arrayBuffer())
  }

  async function bring({ version, base, files }: List) {
    const [place, fresh] = [updates(data), join(updates(data), `${version}.part`)]
    rmSync(fresh, STUBBORN)
    const put = async (path: string, content: Uint8Array) => {
      mkdirSync(dirname(join(fresh, path)), { recursive: true })
      await writeFile(join(fresh, path), content)
    }
    const wanted: [string, number, number][] = []
    for (const [path, [expected, from, size]] of Object.entries(files)) {
      const kept = await readFile(join(folder, path)).catch(() => null)
      if (kept && sum(kept) === expected) await put(path, kept)
      else wanted.push([path, from, size])
    }
    const line = spans(wanted)
    const total = line.reduce((all, { from, to }) => all + to - from, 0) || 1
    let got = 0
    await Promise.all(Array.from({ length: HANDS }, async () => {
      for (let span = line.shift(); span; span = line.shift()) {
        const content = await fetched(version, span.from, span.to)
        for (const [path, from, size] of span.files) {
          const file = gunzipSync(content.subarray(from - span.from, from - span.from + size))
          if (sum(file) !== files[path][0]) throw new Error(`${path} did not arrive whole`)
          await put(path, file)
        }
        got += span.to - span.from
        state = { stage: 'loading', version, share: got / total }
      }
    }))
    rmSync(join(place, version), STUBBORN)
    renameSync(fresh, join(place, version))
    rmSync(join(place, TRYING), { force: true })
    writeFileSync(join(place, `${CURRENT}.new`), JSON.stringify({ version, base }))
    renameSync(join(place, `${CURRENT}.new`), join(place, CURRENT))
    note('update', `${version} is in, ${Math.round(got / 1024)} KB`)
  }

  void check().catch((problem: Error) => note('update', problem.message))
  return {
    read: () => state,
    act() {
      if (state.stage === 'done') again()
      else if (list && (state.stage === 'ready' || state.stage === 'failed')) {
        const { version } = list
        state = { stage: 'loading', version, share: 0 }
        void bring(list).then(
          () => (state = { stage: 'done', version }),
          (problem: Error) => {
            note('update', problem.message)
            state = { stage: 'failed', version }
          },
        )
      }
      return state
    },
  }
}
