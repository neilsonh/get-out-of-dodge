import { FITTINGS, PARTS, SLOT, SLOTS, type Part } from './fittings.ts'
import { FLIP } from './flip.ts'
import { FREED } from './reload.ts'
import type { Good, Gun, Trade } from './goods'

export const PART: Record<Part, { label: string; price: number }> = {
  scope: { label: 'Scope', price: 1200 },
  suppressor: { label: 'Suppressor', price: 2400 },
  extended: { label: 'Extended magazine', price: 1600 },
  taped: { label: 'Taped magazines', price: 1400 },
  quick: { label: 'Quick reload', price: 1400 },
}

export const SOFTER = 0.9
export const HEAVIER = 1.15
export const BRISK = 0.78
export const PAIR = 1.3
export const [LOUD, QUIET] = [60, 16]
const [BARE, AIMED] = [60, 42]

const COUNTER: Partial<Record<Trade, Partial<Record<Part, number>>>> = {
  guns: { scope: 0.85, suppressor: 0.2, extended: 0.7, taped: 0.4, quick: 0.6 },
  outdoors: { scope: 0.85 },
  mart: { scope: 0.4, extended: 0.3 },
  pawn: { scope: 0.3, extended: 0.35, taped: 0.35, quick: 0.35 },
  army: { scope: 0.5, suppressor: 1, extended: 0.9, taped: 0.9, quick: 0.9 },
  surplus: { scope: 0.6, suppressor: 0.9, extended: 0.8, taped: 0.9, quick: 0.9 },
}

const LAST: Trade[] = ['pawn', 'tools', 'outdoors', 'sport', 'garage']

export type Parts = Partial<Record<Gun, Part[]>>

export const kindOf = (part: Part) => (Object.keys(FITTINGS) as Gun[]).find((gun) => FITTINGS[gun]![part])!
export const takes = (gun: Gun) => PARTS.filter((part) => FITTINGS[gun]?.[part])
export const fit = (worn: readonly Part[], part: Part) => [...worn.filter((other) => SLOT[other] !== SLOT[part]), part]
export const each = (gun: Gun, parts: readonly Part[]) => (parts.includes('quick') && FITTINGS[gun]?.quick?.each) || 1
export const wait = (gun: Gun, parts: readonly Part[]) => {
  if (parts.includes('extended')) return FITTINGS[gun]?.extended?.fixed ? 1 : HEAVIER
  return each(gun, parts) > 1 ? PAIR : parts.includes('quick') ? BRISK : 1
}
export const held = (gun: Gun, parts: readonly Part[], clip: number, more: boolean) => Math.ceil(((parts.includes('extended') && FITTINGS[gun]?.extended?.rounds) || clip) * (more ? 1.5 : 1))
export const sane = (gun: Gun, parts: readonly string[] = []) => takes(gun).filter((part) => parts.includes(part)).reduce<Part[]>(fit, [])

export const slots = (gun: Gun, worn: readonly Part[], next: Part | null) =>
  SLOTS.flatMap((slot) => {
    const kinds = takes(gun).filter((part) => SLOT[part] === slot)
    if (!kinds.length) return []
    const [now] = worn.filter((part) => SLOT[part] === slot)
    const fresh = next && SLOT[next] === slot && next !== now ? next : null
    return [{ slot, part: fresh ?? now ?? kinds[0], state: fresh ? 'fresh' : now ? 'worn' : 'bare', out: fresh && now ? now : null }]
  })

const LOOSE = PARTS.map((part): Good => ({ ...PART[part], detail: '', part }))
const rows = new Map<string, Good>()

function row(part: Part, on: Gun) {
  const key = `${on} ${part}`
  if (!rows.has(key)) rows.set(key, { ...PART[part], label: FITTINGS[on]![part]!.label ?? PART[part].label, detail: '', part, on })
  return rows.get(key)!
}

interface Counter {
  trade: Trade
  goods: Good[]
}

export function lay(near: Counter[], luck: () => number) {
  for (const { trade, goods } of near) for (const good of LOOSE) if (luck() < (COUNTER[trade]?.[good.part!] ?? 0)) goods.push(good)
  for (const good of LOOSE) {
    if (near.some(({ goods }) => goods.includes(good))) continue
    const seller = near.find(({ trade }) => COUNTER[trade]?.[good.part!]) ?? LAST.flatMap((trade) => near.find((shop) => shop.trade === trade) ?? [])[0] ?? near.find(({ goods }) => goods.some(({ gun }) => gun === 'm1911'))
    seller?.goods.push(good)
  }
}

export function counter(goods: Good[], guns: Gun[], held: Gun | null) {
  const kinds = goods.flatMap(({ part, on }) => (part && !on ? [part] : []))
  if (!kinds.length) return goods
  const mine = [...guns].sort((a, b) => Number(b === held) - Number(a === held)).flatMap((gun) => takes(gun).filter((part) => kinds.includes(part)).map((part) => row(part, gun)))
  const idle = LOOSE.filter(({ part }) => kinds.includes(part!) && !mine.some((good) => SLOT[good.part!] === SLOT[part!]))
  const arms = goods.filter(({ gun }) => gun)
  return [...arms, ...mine, ...idle, ...goods.filter(({ gun, part }) => !gun && !part)]
}

export interface Stat {
  icon: 'aim' | 'heat' | 'sound' | 'ammo' | 'reload'
  label: string
  now: string
  then: string | null
  better: boolean
}

const times = (lens: number) => Math.tan((BARE * Math.PI) / 360) / Math.tan((lens * Math.PI) / 360)

export function stats(gun: Gun, worn: Part[], next: Part | null, shot: { damage: number; pellets: number; scope?: number; clip: number; reload: number; racks: 'L' | 'R' | null }, punch: number, mag = false): Stat[] {
  const read = (parts: Part[]) => ({
    aim: times(shot.scope ?? (parts.includes('scope') ? FITTINGS[gun]!.scope!.lens! : AIMED)),
    damage: shot.damage * punch * (parts.includes('suppressor') ? SOFTER : 1),
    heard: parts.includes('suppressor') ? QUIET : LOUD,
    rounds: held(gun, parts, shot.clip, punch > 1 && mag),
    reload: (shot.reload * wait(gun, parts)) / each(gun, parts),
    quick: ((shot.reload * wait(gun, parts)) / each(gun, parts)) * (parts.includes('taped') ? (shot.racks ? FLIP.end : FREED) : 1),
  })
  const now = read(worn)
  const then = read(next ? fit(worn, next) : worn)
  const line = (icon: Stat['icon'], label: string, a: number, b: number, show: (value: number) => string, up: boolean): Stat => ({ icon, label, now: show(a), then: show(a) === show(b) ? null : show(b), better: b > a === up })
  return [
    line('aim', 'Aim', now.aim, then.aim, (value) => `${value.toFixed(1)}×`, true),
    line('heat', 'Damage', now.damage, then.damage, (value) => `${shot.pellets > 1 ? `${shot.pellets} × ` : ''}${Math.round(value).toLocaleString('en-US')}`, true),
    line('sound', 'Heard', now.heard, then.heard, (value) => `${value} m`, false),
    line('ammo', 'Rounds', now.rounds, then.rounds, String, true),
    line('reload', 'Reload', now.quick, then.quick, (value) => `${[...new Set([value, value === then.quick ? then.reload : now.reload].map((one) => one.toFixed(1)))].join(' / ')} s`, false),
  ]
}
