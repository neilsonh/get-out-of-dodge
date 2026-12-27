import * as THREE from 'three'

const [MIDDLE, REACH] = [1, 3]

export function bounded(body: THREE.Object3D) {
  body.updateWorldMatrix(true, true)
  const around = new THREE.Sphere(new THREE.Vector3(0, MIDDLE, 0).add(body.getWorldPosition(new THREE.Vector3())), REACH)
  body.traverse((node) => {
    if (!(node instanceof THREE.SkinnedMesh)) return
    node.boundingSphere = around.clone().applyMatrix4(node.matrixWorld.clone().invert())
    node.frustumCulled = true
  })
  const place = body.updateMatrixWorld
  body.updateMatrixWorld = (force) => {
    if (body.visible) place.call(body, force)
  }
  return body
}
