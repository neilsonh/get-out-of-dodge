import * as THREE from 'three'

type Kind = 'plain' | 'skinned' | 'instanced' | 'tinted'

const kind = (mesh: THREE.Mesh): Kind => (mesh instanceof THREE.SkinnedMesh ? 'skinned' : mesh instanceof THREE.InstancedMesh ? (mesh.instanceColor ? 'tinted' : 'instanced') : 'plain')

const depths = { skinned: new THREE.MeshDepthMaterial(), instanced: new THREE.MeshDepthMaterial(), tinted: new THREE.MeshDepthMaterial() }

const cut = (material: THREE.Material) => {
  const { map, alphaMap, displacementMap, alphaTest, alphaToCoverage } = material as THREE.MeshStandardMaterial
  return Boolean(alphaToCoverage || displacementMap || (alphaTest && (map || alphaMap)))
}

export function sortShade(root: THREE.Object3D) {
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || mesh.customDepthMaterial || [mesh.material].flat().some(cut)) return
    const which = kind(mesh)
    if (which !== 'plain') mesh.customDepthMaterial = depths[which]
  })
}

export const perKind = (make: () => THREE.MeshBasicMaterial) => {
  const made: Record<Kind, THREE.MeshBasicMaterial> = { plain: make(), skinned: make(), instanced: make(), tinted: make() }
  return (mesh: THREE.Mesh) => made[kind(mesh)]
}
