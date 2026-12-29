import type { Road } from './town'

const LANE = 3.5
const NARROWEST = 3.1
const WIDE = 17
const FULL = 3.6
const STRIPE = 0.16
const PARKING = 2.4

export interface Mark {
  at: number
  wide: number
  yellow: boolean
  dashed: boolean
}

function highwayMarks({ width, oneway }: Pick<Road, 'width' | 'oneway'>, [left, right]: [number, number]): Mark[] {
  const [from, to] = [left - width / 2, width / 2 - right]
  const line = (at: number, yellow: boolean, dashed = false): Mark => ({ at, wide: STRIPE, yellow, dashed })
  const count = Math.max(1, Math.round((to - from) / FULL))
  const middle = oneway ? Array.from({ length: count - 1 }, (_, i) => line(from + ((to - from) * (i + 1)) / count, false, true)) : [line(-0.18, true), line(0.18, true)]
  return [line(from, Boolean(oneway)), ...middle, line(to, false)]
}

export function laneMarks(road: Pick<Road, 'width' | 'oneway' | 'highway'>, parked: boolean): Mark[] {
  if (road.highway) return highwayMarks(road, road.highway.shoulders)
  const half = road.width / 2
  const edge = parked ? half - PARKING : half - 0.45
  const line = (at: number, yellow = false, dashed = false, wide = 0.11): Mark => ({ at, wide, yellow, dashed })
  const between = (from: number, to: number) => {
    const count = Math.max(1, Math.floor(Math.abs(to - from) / NARROWEST))
    return Array.from({ length: count - 1 }, (_, i) => line(from + ((to - from) * (i + 1)) / count, false, true))
  }
  const sides = parked || road.width >= 13
  if (road.oneway) return [line(-edge, true), ...between(-edge, edge), ...(sides ? [line(edge)] : [])]
  const turning = road.width >= WIDE && !parked
  const middle = turning ? LANE / 2 : 0.17
  const center = turning ? [middle, -middle].flatMap((at) => [line(at, true), line(at - Math.sign(at) * 0.24, true, true)]) : [line(-0.12, true), line(0.12, true)]
  const outer = [1, -1].flatMap((side) => [...between(middle * side, edge * side), ...(sides ? [line(edge * side)] : [])])
  return [...center, ...outer]
}
