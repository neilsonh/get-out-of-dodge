import * as THREE from 'three'
import { perKind } from './shade'
import { reflect } from './surroundings'

const REACH = 1.35
const SIDE = 2048

export const closeup = {
  closeDepth: { value: null as THREE.Texture | null },
  closeMatrix: { value: new THREE.Matrix4() },
  dusk: { value: 0 },
}

const SHADE = `varying vec4 vClose;
uniform sampler2D closeDepth;
float shadeClose() {
  if (any(greaterThan(abs(vClose.xyz - 0.5), vec3(0.5)))) return 1.0;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float lit = 0.0;
  for (int i = 0; i < 10; i++) {
    float angle = turn + float(i) * 2.3999632;
    lit += step(vClose.z - 0.0005, texture2D(closeDepth, vClose.xy + vec2(cos(angle), sin(angle)) * sqrt((float(i) + 0.5) / 10.0) * 0.0011).x);
  }
  return lit / 10.0;
}
void main() {`

export function settle(material: THREE.MeshStandardMaterial, name = 'plain', before?: (shader: THREE.WebGLProgramParametersWithUniforms) => void) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, closeup)
    before?.(shader)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec4 vClose;\nuniform mat4 closeMatrix;\nvoid main() {')
      .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\nvec4 held = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nheld = instanceMatrix * held;\n#endif\nvClose = closeMatrix * (modelMatrix * held + vec4(normalize(inverseTransformDirection(transformedNormal, viewMatrix)) * 0.0025, 0.0));')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', SHADE)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= shadeClose();'))
  }
  material.customProgramCacheKey = () => `settled ${name}`
  reflect(material)
  return material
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
