import type { Road } from './town'

const LANE = 3.5
const NARROWEST = 3.1
const WIDE = 17
const PARKING = 2.4

export interface Mark {
  at: number
  wide: number
  yellow: boolean
  dashed: boolean
}

export function laneMarks(road: Pick<Road, 'width' | 'oneway'>, parked: boolean): Mark[] {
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
