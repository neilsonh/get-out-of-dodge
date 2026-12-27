import * as THREE from 'three'
import type { Look } from './look'

const POLL = 50

export async function warm(look: Look, renderer: THREE.WebGLRenderer, scene: THREE.Scene, extras: THREE.Object3D[], draw: () => void, told: (share: number) => void) {
  scene.add(...extras)
  const timer = setInterval(() => {
    const programs = (renderer.info.programs ?? []) as unknown as { isReady: () => boolean }[]
    told(programs.filter((program) => program.isReady()).length / Math.max(1, programs.length))
  }, POLL)
  await look.prepare()
  clearInterval(timer)
  const changed: [THREE.Object3D, boolean, boolean][] = []
  scene.traverse((item) => {
    if (item instanceof THREE.Light || (item.visible && !item.frustumCulled)) return
    changed.push([item, item.visible, item.frustumCulled])
    item.visible = true
    item.frustumCulled = false
  })
  draw()
  for (const [item, visible, culled] of changed) Object.assign(item, { visible, frustumCulled: culled })
  scene.remove(...extras)
}

export function pictures(scene: THREE.Scene) {
  const found = new Set<THREE.Texture>()
  scene.traverse((item) => {
    for (const material of [(item as THREE.Mesh).material ?? []].flat()) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture && value.image && !value.isRenderTargetTexture) found.add(value)
    }
  })
  return [...found]
}
