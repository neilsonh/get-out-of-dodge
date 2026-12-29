import type { Harm } from './harm'
import type { Prize } from './rare'
import type { Thrown } from './goods'
import type { Loot } from './loot'
import type { StreetAct } from './bustle'
import type { Parting } from './fleet'
import type { Fate } from './tumble'
import type { Point } from './town'

export type Spot3 = [number, number, number]
export type Act =
  | { act: 'daze'; time: number }
  | { act: 'batter'; much: number }
  | { act: 'bruise'; much: number }
  | { act: 'alert' }
  | { act: 'bowl'; fate: Fate; fast: number; way: Point }
  | { act: 'dodge'; way: Point }

export type Deed =
  | { do: 'cop'; cop: number; life: number; act: Act }
  | { do: 'hit'; cop: number; life: number; damage: number; reward: number; push?: Spot3; spot?: Spot3 }
  | { do: 'paid'; reward: number; dead: boolean }
  | { do: 'struck'; harm: Harm; share: number; from: Spot3 }
  | { do: 'begin' }
  | { do: 'call' }
  | { do: 'nuke'; from: Spot3 }
  | { do: 'earn'; much: number }
  | { do: 'grab'; piece: number }
  | { do: 'got'; loot: Loot }
  | { do: 'up' }
  | { do: 'street'; act: StreetAct }
  | { do: 'board'; car: number }
  | { do: 'jack'; mover: number }
  | { do: 'alight'; car: number; at: Parting }
  | { do: 'dent'; car: number; much: number }
  | { do: 'away' }
  | { do: 'build'; x: number; z: number; yaw: number }
  | { do: 'mend'; fence: number }
  | { do: 'spin'; prize: Prize }
  | { do: 'claimed' }
  | { do: 'toss'; kind: Thrown; from: Spot3; toward: Spot3 }
  | { do: 'launch'; gun: string; from: Spot3; toward: Spot3 }
  | { do: 'raid'; at: Spot3; from: Point }
  | { do: 'boom'; from: Spot3 }
  | { do: 'laid'; id: number; at: Spot3; turn: [number, number, number, number] }
  | { do: 'sprung'; id: number; at: Spot3 }
  | { do: 'bang'; gun: string; quiet: boolean; from: Spot3; to: Spot3 }

export const MOST = 1e9
const HOST = new Set(['cop', 'hit', 'begin', 'call', 'nuke', 'grab', 'up', 'bang', 'street', 'board', 'jack', 'alight', 'dent', 'away', 'build', 'mend', 'spin', 'claimed', 'toss', 'launch', 'raid', 'boom', 'laid', 'sprung'])

const fine = (value: unknown): boolean => {
  if (typeof value === 'number') return Math.abs(value) <= MOST
  if (Array.isArray(value)) return value.length <= 4 && value.every((one) => typeof one === 'number' && fine(one))
  if (typeof value === 'object' && value !== null) return Object.values(value).every(fine)
  return value === undefined || typeof value === 'string' || typeof value === 'boolean'
}
const long = (value: unknown, size: number) => Array.isArray(value) && value.length === size
const number = (value: unknown) => typeof value === 'number'

const acts: Record<Act['act'], (act: Record<string, unknown>) => boolean> = {
  daze: ({ time }) => number(time) && (time as number) <= 10,
  batter: ({ much }) => number(much) && (much as number) >= 0,
  bruise: ({ much }) => number(much) && (much as number) >= 0,
  alert: () => true,
  bowl: ({ fate, fast, way }) => ['knock', 'under', 'over'].includes(fate as string) && number(fast) && long(way, 2),
  dodge: ({ way }) => long(way, 2),
}

const streets: Record<StreetAct['act'], (act: Record<string, unknown>) => boolean> = {
  scare: ({ x, z, reach }) => [x, z, reach].every(number),
  harm: ({ mover, much }) => number(mover) && number(much) && (much as number) >= 0,
  butt: ({ mover }) => number(mover),
  slow: ({ mover, speed }) => number(mover) && number(speed),
  local: ({ who, life, fall }) => {
    if (!number(who) || !number(life) || typeof fall !== 'object' || fall === null) return false
    const { act, push, fate, fast, way } = fall as Record<string, unknown>
    return act === 'drop' ? long(push, 2) : act === 'bowl' && acts.bowl({ fate, fast, way })
  },
}

const shaped: Record<string, (deed: Record<string, unknown>) => boolean> = {
  cop: ({ cop, life, act }) => {
    const given = act as { act: Act['act'] } & Record<string, unknown>
    return number(cop) && number(life) && typeof act === 'object' && act !== null && Object.hasOwn(acts, given.act) && acts[given.act](given)
  },
  hit: ({ cop, life, damage, reward, push, spot }) => number(cop) && number(life) && number(damage) && (damage as number) >= 0 && number(reward) && [push, spot].every((one) => one === undefined || long(one, 3)),
  nuke: ({ from }) => long(from, 3),
  bang: ({ gun, from, to }) => typeof gun === 'string' && long(from, 3) && long(to, 3),
  street: ({ act }) => {
    const given = act as { act: StreetAct['act'] } & Record<string, unknown>
    return typeof act === 'object' && act !== null && Object.hasOwn(streets, given.act) && streets[given.act](given)
  },
  build: ({ x, z, yaw }) => [x, z, yaw].every(number),
  mend: ({ fence }) => number(fence),
  spin: ({ prize }) => typeof prize === 'string',
  toss: ({ kind, from, toward }) => typeof kind === 'string' && long(from, 3) && long(toward, 3),
  launch: ({ gun, from, toward }) => typeof gun === 'string' && long(from, 3) && long(toward, 3),
  raid: ({ at, from }) => long(at, 3) && long(from, 2),
  boom: ({ from }) => long(from, 3),
  laid: ({ id, at, turn }) => number(id) && long(at, 3) && long(turn, 4),
  sprung: ({ id, at }) => number(id) && long(at, 3),
  board: ({ car }) => number(car),
  jack: ({ mover }) => number(mover),
  dent: ({ car, much }) => number(car) && number(much),
  alight: ({ car, at }) => {
    const { x, z, angle, gas, health } = (at ?? {}) as Record<string, unknown>
    return number(car) && [x, z, angle, gas, health].every(number)
  },
  grab: ({ piece }) => number(piece),
}

export function readDeed(given: unknown): Deed | null {
  if (typeof given !== 'object' || given === null || !fine(given)) return null
  const deed = given as Record<string, unknown>
  if (typeof deed.do !== 'string' || !HOST.has(deed.do)) return null
  return !Object.hasOwn(shaped, deed.do) || shaped[deed.do](deed) ? (given as Deed) : null
}
