const [WALK, SURFACED] = [0.27, 0.09]
const RIM = 3.4
type Over = (x: number, z: number, margin: number) => boolean

export function tread({ raised, road, path, street }: { raised: ((x: number, z: number) => number) | null; road: Over; path: (x: number, z: number) => boolean; street: Over }) {
  return (x: number, z: number) => {
    if (raised && raised(x, z) >= 0.5) return WALK
    if (road(x, z, 0) || path(x, z)) return SURFACED
    return !raised && street(x, z, RIM) ? WALK : 0
  }
}
