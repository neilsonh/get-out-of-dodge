import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readRequest, type Place } from './src/places.ts'

const TOWN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const RESERVED = new Set(['shared', 'assets', 'desk', 'src'])
const ROOT = ['cover.png', 'ground.jpg', 'hand.json', 'horizon.bin', 'horizon.jpg', 'lots.json', 'matched.json', 'objects.json', 'outskirts.json', 'paint.json', 'paint.png', 'poles.json', 'shapes.json', 'street.json', 'terrain.bin', 'tint.jpg', 'town.json']
const NEEDED = ['town.json', 'terrain.bin', 'ground.jpg']
const WALL = /^walls\/[a-z0-9]+(-[a-z0-9]+)*\.(json|webp)$/
const [HEAD, MOST] = [2 ** 21, 20000]
export const HEAVIEST = 2 ** 28
export const SENT = 'sent'
const GONE = { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }

interface Listing {
  place: Omit<Place, 'id'>
  files: [name: string, size: number][]
}

export const isTown = (id: string) => TOWN.test(id) && !RESERVED.has(id)

const starts = (bytes: Buffer, ...head: number[]) => head.every((value, i) => bytes[i] === value)
const GENUINE: Record<string, (bytes: Buffer) => boolean> = {
  json: (bytes) => {
    JSON.parse(bytes.toString('utf8'))
    return true
  },
  png: (bytes) => starts(bytes, 0x89, 0x50, 0x4e, 0x47),
  jpg: (bytes) => starts(bytes, 0xff, 0xd8, 0xff),
  webp: (bytes) => bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP',
  bin: () => true,
}

export function stampOf(folder: string) {
  const hash = createHash('sha1')
  for (const name of ROOT) if (existsSync(join(folder, name))) hash.update(name).update(readFileSync(join(folder, name)))
  return hash.digest('hex')
}

export function wrap(folder: string) {
  const place = readRequest(JSON.parse(readFileSync(join(folder, 'place.json'), 'utf8')))
  if (!place) throw new RangeError('no place')
  const walls = existsSync(join(folder, 'walls')) ? readdirSync(join(folder, 'walls')).map((name) => `walls/${name}`).filter((name) => WALL.test(name)) : []
  const files = [...ROOT.filter((name) => existsSync(join(folder, name))), ...walls].map((name) => [name, readFileSync(join(folder, name))] as const)
  const head = Buffer.from(JSON.stringify({ place, files: files.map(([name, bytes]) => [name, bytes.length]) } satisfies Listing))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(head.length)
  return Buffer.concat([size, head, ...files.map(([, bytes]) => bytes)])
}

export function unwrap(parcel: Buffer) {
  const long = parcel.length < 4 ? 0 : parcel.readUInt32LE(0)
  if (!long || long > HEAD || parcel.length < 4 + long) throw new RangeError('no list')
  const { place: asked, files } = JSON.parse(parcel.toString('utf8', 4, 4 + long)) as Listing
  const place = readRequest(asked)
  if (!place || !Array.isArray(files) || files.length > MOST) throw new RangeError('bad list')
  let from = 4 + long
  const found = new Map<string, Buffer>()
  for (const [name, size] of files) {
    if (typeof name !== 'string' || !(ROOT.includes(name) || WALL.test(name)) || found.has(name)) throw new RangeError('bad name')
    if (!Number.isSafeInteger(size) || size < 0 || from + size > parcel.length) throw new RangeError('bad size')
    const bytes = parcel.subarray(from, from + size)
    if (!GENUINE[name.split('.').at(-1)!](bytes)) throw new RangeError('bad file')
    found.set(name, bytes)
    from += size
  }
  if (from !== parcel.length || !NEEDED.every((name) => found.has(name))) throw new RangeError('not whole')
  return { place, files: found }
}

export function settle(parcel: Buffer, id: string, towns: string, arriving: string) {
  if (!isTown(id)) throw new RangeError('bad town')
  const { place, files } = unwrap(parcel)
  const [fresh, home] = [join(arriving, id), join(towns, id)]
  rmSync(fresh, GONE)
  mkdirSync(join(fresh, 'walls'), { recursive: true })
  for (const [name, bytes] of files) writeFileSync(join(fresh, name), bytes)
  writeFileSync(join(fresh, SENT), '')
  writeFileSync(join(fresh, 'place.json'), JSON.stringify(place))
  rmSync(home, GONE)
  renameSync(fresh, home)
  rmSync(arriving, GONE)
  return { id, ...place }
}
