export type Panes = 'sash' | 'grille' | 'slider' | 'plain'

export interface House {
  seed: number
  panes: Panes
  frame: string
  door: string
  wide: number
  tall: number
  gap: number
  shutters: string | null
  picture: boolean
  garage: boolean
  boards: boolean
  shed: boolean
  hall: boolean
}

export interface Opening {
  kind: 'window' | 'door' | 'garage'
  u: number
  wide: number
  bottom: number
  top: number
  shutters: boolean
}

export interface Facts {
  seed: number
  height: number
  area: number
  slope: number
}

const STORY = 2.9
const SHED = 38
const HALL = 450
const ENOUGH = 12
const FRAMES = ['#e6e2d8', '#e6e2d8', '#e6e2d8', '#d8d0bd', '#c9c2b2', '#7a6a58']
const SHUTTERS = ['#2b3338', '#3a2f2a', '#28382f', '#4a2424', '#1f2a3a']
const DOORS = ['#6a2a22', '#24384a', '#3b2e24', '#e2ddd0', '#2c3a30', '#1d1f22']
const SIZES: Record<Panes, [number, number]> = { sash: [0.9, 1.45], grille: [0.95, 1.3], slider: [1.5, 1.05], plain: [1.1, 1.2] }

export function roll(seed: number, salt: number) {
  let mixed = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d)
  mixed = Math.imul(mixed ^ (mixed >>> 12), 0x297a2d39)
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296
}

export function pick<T>(list: readonly T[], seed: number, salt: number) {
  return list[Math.floor(roll(seed, salt) * list.length)]
}

export function stories(height: number) {
  return Math.max(1, Math.round((height - 0.2) / STORY))
}

function brightness(color: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  return r * 0.3 + g * 0.59 + b * 0.11
}

export function townColors(measured: string[], fallback: string[]) {
  if (measured.length < ENOUGH) return fallback
  const ordered = [...measured].sort((a, b) => brightness(a) - brightness(b))
  return ordered.slice(Math.floor(ordered.length * 0.25), Math.ceil(ordered.length * 0.8))
}

export function houseStyle({ seed, height, area, slope }: Facts): House {
  const low = stories(height) === 1
  const kinds: Panes[] = low ? ['slider', 'slider', 'plain', 'sash', 'grille'] : ['sash', 'sash', 'grille', 'plain', 'slider']
  const panes = pick(kinds, seed, 1)
  const size = 0.9 + roll(seed, 2) * 0.25
  const [wide, tall] = SIZES[panes]
  const shed = area < SHED
  const hall = area > HALL
  const old = panes === 'sash' || panes === 'grille'
  return {
    seed,
    panes,
    frame: pick(FRAMES, seed, 3),
    door: pick(DOORS, seed, 4),
    wide: wide * size,
    tall: tall * size,
    gap: (hall ? 3.6 : 2.6) + roll(seed, 5) * 1.1,
    shutters: old && !shed && !hall && roll(seed, 6) < 0.3 ? pick(SHUTTERS, seed, 7) : null,
    picture: !hall && roll(seed, 8) < 0.5,
    garage: !hall && slope < 0.7 && roll(seed, 9) < (shed ? 0.6 : 0.4),
    boards: roll(seed, 10) < 0.7,
    shed,
    hall,
  }
}

function spread(from: number, to: number, gap: number, wide: number) {
  const room = to - from
  if (room < wide + 0.7) return []
  const count = Math.max(1, Math.min(Math.round(room / gap), Math.floor(room / (wide + 0.9))))
  return Array.from({ length: count }, (_, i) => from + ((i + 0.5) / count) * room)
}

export function openings(house: House, edge: number, length: number, height: number, entry: boolean): Opening[] {
  const { seed, wide, tall, gap } = house
  const found: Opening[] = []
  const window = (u: number, across: number, bottom: number, top: number, shutters: boolean) => found.push({ kind: 'window', u, wide: across, bottom, top, shutters })
  const free: [number, number][] = []
  let from = 0
  const mirrored = roll(seed, 11) < 0.5
  const place = (u: number) => (mirrored ? length - u : u)
  if (entry && house.garage && height > 2.5 && length > (house.shed ? 3 : 8.5)) {
    const door = length > 12 || (house.shed && length > 5.6) ? 4.8 : 2.6
    const u = house.shed ? length / 2 : 0.7 + door / 2
    found.push({ kind: 'garage', u: place(u), wide: door, bottom: 0, top: 2.15, shutters: false })
    from = u + door / 2
  }
  if (house.shed) {
    if (entry && !found.length && length > 1.8) found.push({ kind: 'door', u: length / 2, wide: 0.9, bottom: 0, top: Math.min(2.05, height - 0.25), shutters: false })
    else if (!entry && length > 3.2 && height > 2.5 && roll(seed + edge, 12) < 0.4) window(length / 2, 0.7, 1.15, 1.95, false)
    return found
  }
  if (entry && length - from > 2.4) {
    const u = from + (length - from) * (0.35 + roll(seed, 13) * 0.3)
    found.push({ kind: 'door', u: place(u), wide: 0.92, bottom: 0, top: 2.08, shutters: false })
    free.push([from + 0.2, u - 0.7], [u + 0.7, length])
  } else free.push([from, length])
  const widest = free.reduce((best, piece) => (piece[1] - piece[0] > best[1] - best[0] ? piece : best))
  const rows = stories(height)
  for (let row = 0; row < rows; row++) {
    const bottom = 0.95 + row * STORY
    const top = Math.min(bottom + tall, height - 0.3)
    if (top - bottom < 0.75) continue
    if (row > 0) {
      for (const u of spread(0, length, entry ? gap : gap * 1.15, wide)) window(u, wide, bottom, top, entry)
      continue
    }
    for (const piece of free) {
      const room = piece[1] - piece[0]
      if (entry && house.picture && piece === widest && room > 3.3) {
        const across = Math.min(2.4, room * 0.55)
        const middle = (piece[0] + piece[1]) / 2
        window(place(middle), across, 0.7, Math.max(top, Math.min(2.2, height - 0.3)), false)
        for (const side of [[piece[0], middle - across / 2 - 0.4], [middle + across / 2 + 0.4, piece[1]]]) {
          for (const u of spread(side[0], side[1], gap, wide)) window(place(u), wide, bottom, top, entry)
        }
        continue
      }
      const spots = spread(piece[0], piece[1], entry ? gap : gap * 1.15, wide)
      const missing = !entry && !house.hall && spots.length > 2 && roll(seed + edge * 31, 20) < 0.5 ? Math.floor(roll(seed + edge * 31, 21) * spots.length) : -1
      spots.forEach((u, i) => i !== missing && window(place(u), wide, bottom, top, entry))
    }
  }
  return found
}

export function isShop(own: boolean, nearby: number) {
  return own || nearby >= 2
}
