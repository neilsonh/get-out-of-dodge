import * as THREE from 'three'

const FLAT = [172.5, 0, 0, 1]
const WORN = [171.7, 0.25, 169.2, 3.7]

export const lid = { value: new THREE.Vector4(999, 0, 0, 1) }

export const cap = (on: boolean, shaped = false) => lid.value.fromArray(!on ? [999, 0, 0, 1] : shaped ? WORN : FLAT)

export function shorn({ geometry, bindMatrix }: THREE.SkinnedMesh, loose: number, head: number) {
  const [position, uv] = ['position', 'uv'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute)
  const index = geometry.index
  const spot = new THREE.Vector3()
  const at = (i: number) => (index ? index.getX(i) : i)
  const gone = new Set<number>()
  for (const { start, count, materialIndex } of geometry.groups) {
    for (let i = start; i < start + count; i += 3) {
      const corners = [at(i), at(i + 1), at(i + 2)]
      const mean = (read: (corner: number) => number) => corners.reduce((sum, corner) => sum + read(corner), 0) / 3
      const tail = materialIndex === head && mean((corner) => uv.getX(corner)) > 0.523 && mean((corner) => uv.getY(corner)) < 0.36 && mean((corner) => spot.fromBufferAttribute(position, corner).applyMatrix4(bindMatrix).z) < -7
      if (materialIndex === loose || tail) gone.add(i)
    }
  }
  return gone
}
