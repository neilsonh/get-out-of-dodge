import * as THREE from 'three'

const LID = 172.5

export const lid = { value: 999 }

export const cap = (on: boolean) => (lid.value = on ? LID : 999)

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
