import { overlaps, type Box } from './crowd.ts'
import type { Point, Tree } from './town'

type Thing = { x: number; z: number; angle: number }

const SIZES: Record<string, { long: number; half: number; shift: number }> = {
  pole: { long: 0.34, half: 0.17, shift: 0 },
  hydrant: { long: 0.36, half: 0.18, shift: 0.3 },
  trash: { long: 0.56, half: 0.28, shift: -0.5 },
  box: { long: 0.7, half: 0.35, shift: 0 },
  bench: { long: 0.5, half: 0.75, shift: 0 },
}
const [LAMP, MAST] = [0.2, 0.2]
const TOUCHING = 0.25

export const trunk = (height: number) => Math.min(0.5, 0.06 + height * 0.0125)

export function stumps(trees: Tree[], things: Map<string, Thing[]>, lamps: Point[], masts: Point[], cars: Box[]) {
  const round = (x: number, z: number, wide: number): Box => ({ x, z, angle: 0, long: wide * 2, half: wide })
  const boxes = [
    ...trees.map(([x, z, height]) => round(x, z, trunk(height))),
    ...lamps.map(([x, z]) => round(x, z, LAMP)),
    ...masts.map(([x, z]) => round(x, z, MAST)),
    ...Object.entries(SIZES).flatMap(([kind, { long, half, shift }]) => (things.get(kind) ?? []).map(({ x, z, angle }) => ({ x: x + Math.cos(angle) * shift, z: z - Math.sin(angle) * shift, angle, long, half }))),
  ]
  return boxes.filter((box) => cars.every((car) => Math.abs(car.x - box.x) > 5 || Math.abs(car.z - box.z) > 5 || !overlaps(box, { ...car, long: car.long + TOUCHING * 2, half: car.half + TOUCHING }))).map(corners)
}

function corners({ x, z, angle, long, half }: Box): { points: Point[] } {
  const corner = (s: number, t: number): Point => [x + (Math.sin(angle) * s * long) / 2 + Math.cos(angle) * t * half, z + (Math.cos(angle) * s * long) / 2 - Math.sin(angle) * t * half]
  return { points: [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)] }
}
