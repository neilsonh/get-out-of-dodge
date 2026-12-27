import * as THREE from 'three'
import { perKind } from './shade'

const REACH = 1.35
const SIDE = 2048

export const closeup = {
  closeDepth: { value: null as THREE.Texture | null },
  closeMatrix: { value: new THREE.Matrix4() },
}

export class Closeup {
  private target = new THREE.WebGLRenderTarget(SIDE, SIDE, { depthTexture: new THREE.DepthTexture(SIDE, SIDE, THREE.UnsignedIntType) })
  private camera = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 0.1, 8)
  private solid = perKind(() => new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }))
  private strands = perKind(() => new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, alphaTest: 0.5 }))
  casters: THREE.Object3D[] = []

  constructor() {
    closeup.closeDepth.value = this.target.depthTexture
  }

  render(renderer: THREE.WebGLRenderer, focus: THREE.Vector3, toward: THREE.Vector3) {
    const { camera } = this
    camera.position.copy(focus).setY(focus.y + 1).addScaledVector(toward, 4)
    camera.lookAt(focus.x, focus.y + 1, focus.z)
    camera.updateMatrixWorld()
    closeup.closeMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []
    const plain = (mesh: THREE.Mesh, material: THREE.Material) => {
      const { map, alphaTest } = material as THREE.MeshStandardMaterial
      if (!alphaTest || !map) return this.solid(mesh)
      const strands = this.strands(mesh)
      strands.map = map
      return strands
    }
    const shown = this.casters.filter((caster) => caster.visible)
    for (const caster of shown) {
      caster.traverseVisible((node) => {
        if (!(node instanceof THREE.Mesh)) return
        swapped.push([node, node.material])
        node.material = Array.isArray(node.material) ? node.material.map((one) => plain(node, one)) : plain(node, node.material)
      })
    }
    const { autoClear } = renderer
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.autoClear = false
    for (const caster of shown) renderer.render(caster as THREE.Scene, camera)
    renderer.autoClear = autoClear
    renderer.setRenderTarget(null)
    for (const [mesh, material] of swapped) mesh.material = material
  }
}
