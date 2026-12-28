import * as THREE from 'three'
import { enliven } from './flesh'
import { lid } from './shear'

export function tressed({ geometry, material }: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }) {
  const detail = new THREE.DataTexture(new Uint8Array([150, 0, 255, 255]), 1, 1)
  detail.needsUpdate = true
  geometry.setAttribute('strand', geometry.getAttribute('tangent')).deleteAttribute('tangent')
  geometry.boundingSphere = null
  const hair = new THREE.MeshStandardMaterial({ map: material.map, color: '#2f2722', roughness: 0.6 })
  hair.map!.colorSpace = THREE.NoColorSpace
  hair.map!.anisotropy = 8
  hair.alphaToCoverage = true
  hair.alphaTest = 0.3
  enliven(hair, { detail, close: true, face: true })
  const alive = hair.onBeforeCompile
  hair.onBeforeCompile = (shader, renderer) => {
    alive.call(hair, shader, renderer)
    Object.assign(shader.uniforms, { lid, grown: { value: 0 } })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec4 strand;\nvarying float vDeep, vHigh;\nvoid main() {\nvDeep = strand.w * 0.5 + 0.5;\nvHigh = position.y;')
      .replace(/vec3 combed = [^;]*;/, 'vec3 combed = strand.xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying float vDeep, vHigh;\nuniform float lid;\nvoid main() {\nif (vHigh > lid) discard;')
      .replace('#include <map_fragment>', `vec4 lock = texture2D(map, vMapUv);
        float deep = mix(0.5, 1.0, vDeep);
        diffuseColor.rgb *= lock.r * lock.r * 1.5 * deep;
        vec2 wide = vec2(textureSize(map, 0)) * fwidth(vMapUv);
        diffuseColor.a = clamp(lock.a * (1.0 + 0.3 * log2(max(1.0, max(wide.x, wide.y)))), 0.0, 1.0);
        if (diffuseColor.a < 0.1) discard;`)
      .replace('#include <alphatest_fragment>', '')
      .replace('vec3 first = normalize(strand + geometryNormal * 0.08), second = normalize(strand - geometryNormal * 0.14);', 'float stray = (lock_ - 0.5) * 0.35;\n    vec3 first = normalize(strand + geometryNormal * (0.08 + stray)), second = normalize(strand - geometryNormal * (0.14 - stray));')
      .replace('float fleshy = 0.0', 'float lock_ = 0.5;\nfloat fleshy = 0.0')
      .replace('closeShade = shadeClose();', 'lock_ = lock.r;\n        closeShade = shadeClose() * mix(0.5, 1.0, vDeep);')
  }
  hair.customProgramCacheKey = () => 'tressed'
  const mesh = new THREE.Mesh(geometry, hair)
  mesh.name = 'hair'
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}
