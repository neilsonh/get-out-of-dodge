import { along, type Way } from './routes.ts'

const [STEP, SAME] = [3, 4]

export interface Goal {
  x: number
  z: number
  off: number
  spots: Map<number, number>
  toll: Float64Array
}

export function goalNear(ways: Way[], x: number, z: number): Goal | null {
  const near: { way: number; at: number; off: number }[] = []
  ways.forEach((way, i) => {
    if (way.turn || (!way.next.length && !way.exit)) return
    let best = { way: i, at: 0, off: Infinity }
    for (let at = 0; at <= way.long + STEP; at += STEP) {
      const spot = along(way, at)
      const off = Math.hypot(spot.x - x, spot.z - z)
      if (off < best.off) best = { way: i, at: Math.min(at, way.long), off }
    }
    near.push(best)
  })
  const least = Math.min(...near.map(({ off }) => off))
  if (!Number.isFinite(least)) return null
  const spots = new Map(near.filter(({ off }) => off < least + SAME).map(({ way, at }) => [way, at]))
  return { x, z, off: least, spots, toll: tolls(ways, spots) }
}

export function tolls(ways: Way[], spots: Map<number, number>) {
  const toll = new Float64Array(ways.length).fill(Infinity)
  const before = ways.map((): number[] => [])
  ways.forEach((way, i) => way.next.forEach((next) => before[next].push(i)))
  const heap: [number, number][] = []
  const push = (cost: number, way: number) => {
    let i = heap.push([cost, way]) - 1
    while (i && heap[(i - 1) >> 1][0] > heap[i][0]) {
      const up = (i - 1) >> 1
      ;[heap[up], heap[i]] = [heap[i], heap[up]]
      i = up
    }
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()!
    if (!heap.length) return top
    heap[0] = last
    for (let i = 0; ; ) {
      let least = i
      for (const child of [i * 2 + 1, i * 2 + 2]) if (child < heap.length && heap[child][0] < heap[least][0]) least = child
      if (least === i) return top
      ;[heap[least], heap[i]] = [heap[i], heap[least]]
      i = least
    }
  }
  for (const [way, at] of spots) {
    toll[way] = at
    push(at, way)
  }
  while (heap.length) {
    const [cost, way] = pop()
    if (cost > toll[way]) continue
    for (const from of before[way]) {
      const total = cost + ways[from].long
      if (total >= toll[from]) continue
      toll[from] = total
      push(total, from)
    }
  }
  return toll
}

export function remaining(ways: Way[], { spots, toll }: Goal, way: number, at: number) {
  const spot = spots.get(way)
  if (spot !== undefined && spot >= at - 1) return Math.max(0, spot - at)
  return ways[way].long - at + Math.min(Infinity, ...ways[way].next.map((next) => toll[next]))
}
