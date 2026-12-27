import * as THREE from 'three'

export class Fixed extends THREE.Group {
  add(...items: THREE.Object3D[]) {
    for (const item of items) item.updateMatrixWorld(true)
    return super.add(...items)
  }

  updateMatrixWorld() {}
}
