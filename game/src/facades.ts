export type Style = 'home' | 'glass' | 'ribbon' | 'grid' | 'store' | 'warehouse' | 'hall'

export interface Look {
  height: number
  area: number
  pitched: boolean
  use: string | null
  tenants: number
  color: string | null
  material?: string | null
  roll: number
  crowned?: boolean
}

const USES: Record<string, Style> = {
  apartments: 'grid',
  dormitory: 'grid',
  hotel: 'grid',
  hospital: 'grid',
  school: 'grid',
  college: 'grid',
  university: 'grid',
  government: 'grid',
  public: 'grid',
  office: 'ribbon',
  retail: 'store',
  supermarket: 'store',
  commercial: 'store',
  industrial: 'warehouse',
  warehouse: 'warehouse',
  hangar: 'warehouse',
  factory: 'warehouse',
}
const WORSHIP = new Set(['temple', 'church', 'cathedral', 'chapel', 'religious', 'mosque', 'synagogue', 'monastery', 'shrine'])
const TALL = 13
const MIDDLE = 7.6
const BIG = 900
const FLOOR = 3.7
const HALL_FLOOR = 9

export const worship = (use?: string | null) => WORSHIP.has(use ?? '')

export function cold(color: string) {
  const [r, , b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  return b - r > 10
}

export function styleOf({ height, area, pitched, use, tenants, color, material, roll, crowned = false }: Look): Style {
  if (crowned && (!use || worship(use))) return 'hall'
  if (pitched || area < 250) return 'home'
  const known = use ? USES[use] : undefined
  const high = height >= TALL
  if (worship(use) && (high || area >= BIG)) return 'hall'
  if (known === 'warehouse') return 'warehouse'
  if (high) {
    if (material === 'glass') return 'glass'
    if (known === 'grid') return 'grid'
    if (!material && area > BIG / 2 && color && cold(color)) return 'glass'
    return known === 'ribbon' || (area > BIG && roll < 0.55) ? 'ribbon' : 'grid'
  }
  if (known === 'grid') return 'grid'
  if (known === 'store' || tenants > 0) return height > MIDDLE + 1.5 && area < BIG * 3 ? 'ribbon' : 'store'
  if (known === 'ribbon') return 'ribbon'
  if (area < BIG) return 'home'
  return height > MIDDLE ? 'grid' : 'warehouse'
}

export interface Pane {
  from: number
  to: number
  bottom: number
  top: number
}

export function panes(style: Style, length: number, height: number, from = 0): Pane[] {
  const floors = Math.max(1, Math.round((height - from) / (style === 'hall' ? HALL_FLOOR : FLOOR)))
  const each = (height - from) / floors
  const wide = style === 'hall' ? 4.6 : style === 'grid' ? 3.1 : style === 'glass' ? 1.6 : 1.8
  const side = style === 'glass' ? 0.12 : 0.6
  const room = length - side * 2
  if (room < 1.4) return []
  const count = Math.max(1, Math.round(room / wide))
  const [low, high] = style === 'hall' ? [Math.min(1.6, each * 0.3), each * 0.82] : style === 'glass' ? [0.32, each - 0.06] : style === 'ribbon' ? [0.95, Math.min(each - 0.75, 2.85)] : [0.9, Math.min(each - 0.55, 2.7)]
  const inset = style === 'hall' ? Math.max(0.35, (room / count - 1.3) / 2) : style === 'grid' ? Math.max(0.35, (room / count - 1.7) / 2) : 0.035
  return Array.from({ length: floors }, (_, row) => from + row * each).flatMap((base) =>
    Array.from({ length: count }, (_, i): Pane => ({ from: side + (i * room) / count + inset, to: side + ((i + 1) * room) / count - inset, bottom: base + low, top: base + high })),
  )
}

export interface Tenant {
  name: string
  at: number
}

export function shareFront(tenants: Tenant[], length: number, gap = 7.5): Tenant[] {
  const most = Math.max(1, Math.floor(length / gap))
  const kept = tenants.slice(0, most).sort((a, b) => a.at - b.at)
  return kept.map(({ name }, i) => ({ name, at: ((i + 0.5) / kept.length) * length }))
}
