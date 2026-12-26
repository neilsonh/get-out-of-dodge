import { bar, beam, box, DARK, HOLE, hoop, lathe, pin, plate, STEEL, strap, type Line, type Section } from './smith'
import type * as THREE from 'three'

export const post = (z: number, y: number, tall: number, material: THREE.Material = DARK, deep = 15) => plate([[z - deep / 2 - 2, y], [z + deep / 2 + 2, y], [z + 3, y + tall, 0.6], [z - 1.5, y + tall, 0.6]], 3.4, material, { bevel: 0.5 })
export const hooded = (z: number, y: number, tall: number, material: THREE.Material = DARK) => [box(13, 5, 15, [0, y + 2, z], material, 1), box(2.2, tall - 5, 3, [0, y + tall / 2, z], material, 0.5), hoop(z - 6, z + 6, 8.6, 7, material, y + tall - 4)]
export const winged = (z: number, y: number, tall: number, material: THREE.Material = DARK) => [
  plate([[z - 11, y], [z + 11, y], [z + 6, y + tall * 0.5], [z - 6, y + tall * 0.5]], 9, material, { bevel: 0.8 }), box(2.2, tall * 0.6, 2.6, [0, y + tall * 0.7, z], material, 0.5),
  ...[-1, 1].map((side) => plate([[z - 6, y + tall * 0.35], [z + 6, y + tall * 0.35], [z + 4, y + tall + 2, 2], [z - 4, y + tall + 2, 2]], 2, material, { x: side * 6.6, bevel: 0.4 })),
]
export const aperture = (z: number, y: number, tall: number, material: THREE.Material = DARK) => [box(22, 6, 15, [0, y + 3, z], material, 1), hoop(z - 2, z + 2, 5.4, 2.2, material, y + tall), box(6, tall - 7, 4, [0, y + tall / 2 + 0.6, z], material, 0.8), ...[-1, 1].map((side) => plate([[z - 7, y], [z + 7, y], [z + 4, y + tall + 7, 2], [z - 4, y + tall + 7, 2]], 2.2, material, { x: side * 10, bevel: 0.5 }))]
export const tangent = (z: number, y: number, long: number, material: THREE.Material = DARK) => [bar([[8.5, y - 2], [8.5, y + 2, 1]], z - long / 2, z + long / 2, material, 0.6), plate([[z - long / 2 + 2, y + 2], [z + long / 2 - 4, y + 1], [z + long / 2 - 4, y + 3.5], [z - long / 2 + 2, y + 7, 1]], 11, material, { bevel: 0.6 }), box(15, 5, 7, [0, y + 5, z + 3], material, 0.8), ...[-1, 1].map((side) => box(4.4, 4.5, 4, [side * 3.8, y + 8.4, z - long / 2 + 4], material, 0.6))]
export const sling = (z: number, y: number, side = 0) => [hoop(z - 1.4, z + 1.4, 9, 6.6, STEEL, y, side), pin(y + 8, z, 3, 9, STEEL, side)]
export const barrel = (from: number, to: number, y: number, back: number, front: number, material: THREE.Material) => lathe([[from, back], [to - 2, front], [to, front - 1.4]], material, { y })

export const butt = (from: number, to: number, high: number, drop: number, tall: number, wide = 20): Section[] => {
  const long = to - from
  return [[to, high, tall * 0.42, wide * 0.88], [to - long * 0.12, high - drop * 0.12, tall * 0.4, wide * 0.84], [to - long * 0.32, high - drop * 0.42, tall * 0.5, wide * 0.84], [to - long * 0.6, high - drop * 0.72, tall * 0.76, wide * 0.94], [to - long * 0.9, high - drop * 0.95, tall * 0.97, wide * 1.02], [from, high - drop, tall, wide]]
}
export const heel = (from: number, high: number, tall: number, wide: number, deep = 9): Section[] => [[from + 1, high, tall + 0.4, wide + 0.5], [from - deep * 0.6, high - 0.4, tall + 0.6, wide + 0.5], [from - deep, high - 0.6, tall - 2, wide - 2]]
export const wrist: Section[] = [[-30, 4, 24, 18.5], [-75, -14, 22, 16.5], [-120, -26, 24, 16.5], [-180, -34, 35, 18.5], [-255, -45, 50, 21], [-325, -55, 61, 21.5]]

export const knurled = (y: number, z: number, radius: number, wide: number, x: number, material: THREE.Material = DARK, teeth = 28) => {
  const line: Line = Array.from({ length: teeth * 2 }, (_, i) => {
    const angle = (i / (teeth * 2)) * Math.PI * 2
    const far = radius - (i % 2) * radius * 0.09
    return [z + Math.cos(angle) * far, y + Math.sin(angle) * far]
  })
  const side = Math.sign(x)
  return [plate(line, wide * 0.72, material, { x, bevel: 0.5 }), pin(y, z, radius * 0.9, wide, material, x), pin(y, z, radius * 0.62, wide + 0.8, STEEL, x), pin(y, z, radius * 0.5, wide + 1, material, x), box(0.8, radius * 0.16, radius * 0.86, [x + side * (wide / 2 + 0.4), y, z], HOLE, 0.1)]
}

export const peep = (z: number, y: number, sight: number, half: number, material: THREE.Material = DARK) => {
  const ear = (side: number) => plate([[z - 13, y - 8, 2], [z - 13, y + 5, 3], [z - 10.5, sight + 4, 5], [z - 3, sight + 10.5, 6], [z + 5, sight + 9, 6], [z + 11, sight, 5], [z + 14, y, 3], [z + 14, y - 8, 1]], 3, material, { x: side * half, bevel: 0.9 })
  return [
    ear(1), ear(-1), plate([[z - 9, y - 6], [z - 9, y + 2, 2], [z - 5, sight - 8, 2], [z + 4, sight - 7, 2], [z + 9, y + 1, 3], [z + 9, y - 6]], half * 2 - 3.6, material, { bevel: 0.8 }),
    ...[-3.4, 0, 3.4].map((off) => box(half * 2 - 5, 0.7, 0.7, [0, y + 4.4 + off * 0.5, z - 8 + off * 0.35], HOLE, 0.2)),
    strap([[z - 4, sight - 9], [z - 4.6, sight - 5], [z - 4, sight - 3]], 2.6, 7, material), hoop(z - 6, z - 1.4, 5.8, 2.1, material, sight), hoop(z - 6.8, z - 5.6, 5, 2.9, STEEL, sight),
  ]
}

export const claws = (z: number, y: number, tall: number, material: THREE.Material = DARK) => {
  const arc = (side: number) => {
    const ring = (radius: number, order: number[]) => order.map((i): [number, number] => {
      const angle = -Math.PI / 2 + (i / 14) * 2.35
      return [side * Math.cos(angle) * radius, y + tall - 2 + Math.sin(angle) * radius]
    })
    const order = Array.from({ length: 15 }, (_, i) => i)
    const line = [...ring(11, order), ...ring(8.4, order.reverse())]
    return beam(side > 0 ? line : line.reverse(), z - 5, z + 5, material, 0.5)
  }
  return [arc(1), arc(-1), bar([[0, y - 2], [7, y - 2], [5, y + tall - 11], [0, y + tall - 11]], z - 7, z + 7, material, 0.6), pin(y + 3, z, 2.4, 16, STEEL), lathe([[-7, 2.2], [0, 1.5], [6, 1.3]], material)].map((mesh, i) => {
    if (i === 4) mesh.geometry.rotateX(-Math.PI / 2).translate(0, (y + tall - 6) / 1000, z / 1000)
    return mesh
  })
}
