import type { Point } from './town'

export function inside(points: Point[], x: number, z: number) {
  let result = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[i]
    const [bx, bz] = points[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) result = !result
  }
  return result
}

const side = (a: Point, b: Point, [x, z]: Point) => Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]))

export const crosses = (a: Point, b: Point, c: Point, d: Point) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)
