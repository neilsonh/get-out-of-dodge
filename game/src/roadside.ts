type Point = [number, number]

const [CLOSEST, FARTHEST] = [2.5, 14]

export function roadside({ x, z, dx, dz, road }: { x: number; z: number; dx: number; dz: number; road: { width: number } }, open: (at: Point) => boolean): { door: Point; out: Point } {
  const long = Math.hypot(dx, dz) || 1
  const [ax, az] = [-dz / long, dx / long]
  for (let off = road.width / 2 + CLOSEST; off < road.width / 2 + FARTHEST; off++) {
    for (const side of [1, -1]) {
      const door: Point = [x + ax * off * side, z + az * off * side]
      if (open(door)) return { door, out: [-ax * side, -az * side] }
    }
  }
  return { door: [x, z], out: [ax, az] }
}
