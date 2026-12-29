import * as THREE from 'three'
import { enliven } from './flesh'

const SKINS = import.meta.glob('./reach/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>

let hide: Promise<THREE.MeshStandardMaterial> | undefined

export function leather() {
  const print = async (name: string) => {
    const texture = await new THREE.TextureLoader().loadAsync(SKINS[`./reach/glove-${name}.webp`])
    texture.flipY = false
    texture.anisotropy = 8
    if (name === 'color') texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }
  return (hide ??= Promise.all(['color', 'normal', 'surface'].map(print)).then(([map, normalMap, detail]) => enliven(new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.6 }), { detail, close: true, face: false })))
}
