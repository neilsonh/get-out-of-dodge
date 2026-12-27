import { inside } from './inside.ts'
import type { Point } from './town'

const CELL = 40
const [LONG, HALF] = [4.7, 0.95]

export interface Box {
  x: number
  z: number
  angle: number
  long: number
  half: number
}

const sides = ({ angle }: Box): Point[] => [[Math.sin(angle), Math.cos(angle)], [Math.cos(angle), -Math.sin(angle)]]

export function overlaps(one: Box, other: Box) {
  const [ones, others] = [sides(one), sides(other)]
  const reach = (box: Box, [along, across]: Point[], [x, z]: Point) => (box.long / 2) * Math.abs(along[0] * x + along[1] * z) + box.half * Math.abs(across[0] * x + across[1] * z)
  return [...ones, ...others].every((axis) => Math.abs((other.x - one.x) * axis[0] + (other.z - one.z) * axis[1]) < reach(one, ones, axis) + reach(other, others, axis))
}

class Cells<T> {
  private cells = new Map<string, T[]>()

  add(item: T, [x0, z0, x1, z1]: [number, number, number, number]) {
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) {
      for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
        const key = `${x},${z}`
        const found = this.cells.get(key)
        if (found) found.push(item)
        else this.cells.set(key, [item])
      }
    }
  }

  at(x: number, z: number) {
    return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []
  }
}

function edgePoints(box: Box): Point[] {
  const [along, across] = sides(box)
  return [-1, 0, 1].flatMap((s) => [-1, 0, 1].map((t): Point => [box.x + (along[0] * s * box.long) / 2 + across[0] * t * box.half, box.z + (along[1] * s * box.long) / 2 + across[1] * t * box.half]))
}

export function uncrowded<T extends { x: number; z: number; angle: number }>(spots: T[], walls: Point[][]) {
  const built = new Cells<Point[]>()
  for (const points of walls) {
    const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)]
    built.add(points, [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)])
  }
  const taken = new Cells<Box>()
  return spots.filter(({ x, z, angle }) => {
    const box = { x, z, angle, long: LONG, half: HALF }
    if (taken.at(x, z).some((other) => overlaps(box, other))) return false
    if (edgePoints(box).some(([px, pz]) => built.at(px, pz).some((points) => inside(points, px, pz)))) return false
    taken.add(box, [x - LONG, z - LONG, x + LONG, z + LONG])
    return true
  })
}
