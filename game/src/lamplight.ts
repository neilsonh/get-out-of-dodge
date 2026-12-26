import * as THREE from 'three'
import type { Ground } from './town'

export interface Glow {
  x: number
  z: number
  reach: number
  bright: number
}

const SPACING = 2

export function pools(glows: Glow[], size: number, high: (x: number, z: number) => number) {
  const side = Math.ceil(size / SPACING)
  const data = new Float32Array(side * side * 2)
  const strongest = new Float32Array(side * side)
  for (const { x, z, reach, bright } of glows) {
    const [c, r] = [(x + size / 2) / SPACING, (z + size / 2) / SPACING]
    const wide = reach / SPACING
    const base = high(x, z)
    for (let row = Math.max(0, Math.floor(r - wide)); row <= Math.min(side - 1, r + wide); row++) {
      for (let column = Math.max(0, Math.floor(c - wide)); column <= Math.min(side - 1, c + wide); column++) {
        const away = Math.hypot(column + 0.5 - c, row + 0.5 - r) / wide
        if (away >= 1) continue
        const light = bright * (1 - away) * (1 - away) * (1 + away)
        const at = row * side + column
        data[at * 2] = Math.min(1.6, data[at * 2] + light)
        if (light <= strongest[at]) continue
        strongest[at] = light
        data[at * 2 + 1] = base
      }
    }
  }
  return { side, data }
}

export class Lamplight {
  private pool = { value: null as THREE.Texture | null }
  private lit = { value: 0 }
  private town = { value: 1 }
  private done = new WeakSet<THREE.Material>()

  constructor(glows: Glow[], size: number, ground: Ground) {
    const { side, data } = pools(glows, size, (x, z) => ground.at(x, z))
    const half = new Uint16Array(data.length)
    const base = ground.at(0, 0)
    for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(i % 2 && data[i] ? data[i] - base : data[i])
    const texture = new THREE.DataTexture(half, side, side, THREE.RGFormat, THREE.HalfFloatType)
    texture.magFilter = texture.minFilter = THREE.LinearFilter
    texture.needsUpdate = true
    this.pool.value = texture
    this.town.value = size
    this.base.value = base
  }

  private base = { value: 0 }

  set(night: boolean) {
    this.lit.value = night ? 1 : 0
  }

  reach(root: THREE.Object3D) {
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) this.add(material)
    })
  }

  add(material: THREE.Material) {
    if (this.done.has(material) || !(material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial)) return
    this.done.add(material)
    const before = material.onBeforeCompile
    const key = material.customProgramCacheKey.bind(material)
    const named = key()
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      Object.assign(shader.uniforms, { lampPool: this.pool, lampLit: this.lit, lampTown: this.town, lampBase: this.base })
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform sampler2D lampPool;\nuniform float lampLit, lampTown, lampBase;\nvoid main() {')
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          if (lampLit > 0.0) {
            vec3 lampSpot = cameraPosition - vViewPosition * mat3(viewMatrix);
            vec2 lampHere = texture2D(lampPool, lampSpot.xz / lampTown + 0.5).rg;
            float lampUp = lampSpot.y - lampBase - lampHere.g;
            float lampFade = smoothstep(9.0, 2.5, lampUp) * smoothstep(-4.0, -1.0, lampUp);
            float lampFace = 0.6 + 0.4 * dot(normal, viewMatrix[1].xyz);
            reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.66, 0.34) * lampHere.r * lampFade * lampFace * lampLit * 1.25;
          }`,
        )
    }
    material.customProgramCacheKey = () => `${named}|lamplit`
    material.needsUpdate = true
  }
}
