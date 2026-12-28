import * as THREE from 'three'
import { enliven } from './flesh'
import { lid } from './shear'

const [KNOT, BROW] = [new THREE.Vector3(0.1, 160.7, -10), new THREE.Vector3(0, 164, 9)]
const POLE = KNOT.clone().sub(BROW).normalize()
const MIDDLE = KNOT.clone().add(BROW).divideScalar(2)
const ACROSS = new THREE.Vector3(1, 0, 0).addScaledVector(POLE, -POLE.x).normalize()
const OVER = new THREE.Vector3().crossVectors(POLE, ACROSS)

const vec = ({ x, y, z }: THREE.Vector3) => `vec3(${[x, y, z].map((value) => value.toFixed(6)).join(', ')})`

const FLOW = `
varying vec4 vTrait;
varying vec3 vRest;
uniform vec4 lid;
uniform sampler2D flowMap;
void flow(out float root) {
  vec3 at = vRest - ${vec(MIDDLE)};
  float around = atan(dot(at, ${vec(OVER)}), dot(at, ${vec(ACROSS)})) * 0.15915494, other = fract(around);
  float far = acos(clamp(dot(normalize(at), ${vec(POLE)}), -1.0, 1.0)) * 0.31830989;
  bool here = fwidth(around) < fwidth(other);
  float turn = around * 3.0 + 0.008 * sin(far * 21.0) + 0.02 * sin(far * 9.0);
  float acrossX = 3.0 * (here ? dFdx(around) : dFdx(other)), acrossY = 3.0 * (here ? dFdy(around) : dFdy(other));
  vec2 dx = vec2(acrossX, dFdx(far)), dy = vec2(acrossY, dFdy(far));
  tress = textureGrad(flowMap, vec2(turn, far), dx, dy).r;
  slant = textureGrad(flowMap, vec2(turn + 0.0015, far), dx, dy).r - textureGrad(flowMap, vec2(turn - 0.0015, far), dx, dy).r;
  root = textureGrad(flowMap, vec2(turn * 2.0, 0.9), dx * 2.0, dy * 2.0).r;
}
`

export function tressed({ geometry, material }: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }, skeleton: THREE.Skeleton) {
  const detail = new THREE.DataTexture(new Uint8Array([150, 0, 255, 255]), 1, 1)
  detail.needsUpdate = true
  geometry.setAttribute('strand', geometry.getAttribute('tangent')).deleteAttribute('tangent')
  geometry.setAttribute('trait', geometry.getAttribute('color')).deleteAttribute('color')
  geometry.boundingSphere = null
  const flowMap = { value: material.normalMap }
  const hair = new THREE.MeshStandardMaterial({ map: material.map, color: '#2d2721', roughness: 0.6 })
  for (const map of [material.map!, material.normalMap!]) {
    map.colorSpace = THREE.NoColorSpace
    map.anisotropy = 8
  }
  hair.alphaToCoverage = true
  hair.alphaTest = 0.3
  enliven(hair, { detail, close: true, face: true })
  const alive = hair.onBeforeCompile
  hair.onBeforeCompile = (shader, renderer) => {
    alive.call(hair, shader, renderer)
    Object.assign(shader.uniforms, { lid, flowMap, grown: { value: 0 } })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec4 strand, trait;\nvarying vec4 vTrait;\nvarying vec3 vRest;\nvoid main() {\nvTrait = trait;\nvRest = position;')
      .replace(/vec3 combed = [^;]*;/, 'vec3 combed = strand.xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${FLOW}\nvoid main() {\nif (vRest.y > lid.x + lid.y * vRest.z && (lid.y == 0.0 || vRest.z > 0.0 || length(vRest.xy - vec2(0.0, lid.z)) > lid.w)) discard;`)
      .replace('#include <map_fragment>', `float deep = mix(0.5, 1.0, clamp(vTrait.w, 0.0, 1.0));
        if (vTrait.x > 0.5) {
          float root;
          flow(root);
          diffuseColor.a = smoothstep(0.0, 0.24, vTrait.y * 4.0 - root * 1.5 + 0.14);
        } else {
          vec4 lock = texture2D(map, vMapUv);
          tress = lock.r;
          vec2 wide = vec2(textureSize(map, 0)) * fwidth(vMapUv);
          diffuseColor.a = clamp(lock.a * (1.0 + 0.3 * log2(max(1.0, max(wide.x, wide.y)))), 0.0, 1.0);
        }
        diffuseColor.rgb *= tress * tress * 1.5 * deep;
        if (diffuseColor.a < 0.1) discard;`)
      .replace('#include <alphatest_fragment>', '')
      .replace('float fleshy = 0.0', 'float tress = 0.5, slant = 0.0;\nfloat fleshy = 0.0')
      .replace('vec3 first = normalize(strand + geometryNormal * 0.08), second = normalize(strand - geometryNormal * 0.14);', 'float stray = (tress - 0.5) * 0.35;\n    vec3 first = normalize(strand + geometryNormal * (0.08 + stray)), second = normalize(strand - geometryNormal * (0.14 - stray));')
      .replace('vec3 glint = vec3(0.011) * shine(first, half_, 90.0) + (material.diffuseContribution * 0.7 + 0.002) * shine(second, half_, 26.0);', 'vec3 glint = vec3(0.024) * (0.3 + tress) * shine(first, half_, 130.0) + (vec3(dot(material.diffuseContribution, vec3(0.37))) + 0.003) * vec3(1.0, 1.05, 1.2) * (0.4 + tress) * shine(second, half_, 24.0);')
      .replace('closeShade = shadeClose();', `closeShade = clamp(shadeClose() * mix(0.5, 1.0, vTrait.w), 0.0001, 1.0);
        normal = normalize(normal + normalize(cross(strand, normal)) * slant * 0.9);`)
      .replace('reflectedLight.indirectSpecular *= 1.0 - hairy * 0.72 - fleshy * 0.35 - woven * 0.4;', `reflectedLight.indirectSpecular *= 0.28;
        float along = dot(strand, normalize(vViewPosition));
        vec3 sky = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.0005));
        reflectedLight.indirectSpecular += sky * 0.11 * pow(max(0.0, 1.0 - along * along), 3.0) * (0.35 + tress) * smoothstep(-0.5, 1.0, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));`)
  }
  hair.customProgramCacheKey = () => 'tressed'
  const mesh = new THREE.SkinnedMesh(geometry, hair)
  mesh.name = 'hair'
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.bind(skeleton, new THREE.Matrix4())
  return mesh
}
