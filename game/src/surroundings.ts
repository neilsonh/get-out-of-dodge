import * as THREE from 'three'

const MOVED = 45
const EVERY = 8
const SIDE = 128

export const surroundings = { materials: new Set<THREE.MeshStandardMaterial>(), view: null as THREE.Texture | null }

export function reflect(material: THREE.MeshStandardMaterial) {
  surroundings.materials.add(material)
  if (!surroundings.view || material.envMap === surroundings.view) return
  material.envMap = surroundings.view
  material.needsUpdate = true
}

export class Surroundings {
  private cube = new THREE.WebGLCubeRenderTarget(SIDE, { type: THREE.HalfFloatType })
  private eyes = new THREE.CubeCamera(0.3, 110, this.cube)
  private filter: THREE.PMREMGenerator
  private soft: THREE.WebGLRenderTarget | null = null
  private spot = new THREE.Vector3(Infinity, 0, 0)
  private side = 6
  private turn = 0

  constructor(renderer: THREE.WebGLRenderer) {
    this.filter = new THREE.PMREMGenerator(renderer)
  }

  stale() {
    this.spot.x = Infinity
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, focus: THREE.Vector3, hidden: THREE.Object3D[]) {
    const first = this.spot.x === Infinity
    if (this.side > 5) {
      if (!first && this.spot.distanceTo(focus) < MOVED) return
      this.spot.copy(focus)
      this.eyes.position.copy(focus).setY(focus.y + 1.45)
      this.eyes.updateMatrixWorld(true)
      if (this.eyes.coordinateSystem !== renderer.coordinateSystem) {
        this.eyes.coordinateSystem = renderer.coordinateSystem
        this.eyes.updateCoordinateSystem()
        this.eyes.updateMatrixWorld(true)
      }
      this.side = 0
    }
    if (!first && this.turn++ % EVERY) return
    const shown = hidden.map((item) => item.visible)
    for (const item of hidden) item.visible = false
    const { toneMapping, shadowMap } = renderer
    const { autoUpdate } = shadowMap
    renderer.toneMapping = THREE.NoToneMapping
    shadowMap.autoUpdate = first
    do {
      renderer.setRenderTarget(this.cube, this.side)
      renderer.render(scene, this.eyes.children[this.side] as THREE.PerspectiveCamera)
      shadowMap.autoUpdate = false
      this.side++
    } while (first && this.side < 6)
    shadowMap.autoUpdate = autoUpdate
    hidden.forEach((item, i) => (item.visible = shown[i]))
    if (this.side > 5) {
      this.soft = this.filter.fromCubemap(this.cube.texture, this.soft as THREE.WebGLCubeRenderTarget | null)
      surroundings.view = this.soft.texture
      surroundings.materials.forEach(reflect)
    }
    renderer.toneMapping = toneMapping
    renderer.setRenderTarget(null)
  }
}
