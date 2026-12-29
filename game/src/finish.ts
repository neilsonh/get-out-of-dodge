import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

const DEPTH = `
uniform sampler2D depth;
uniform mat4 unproject;
uniform vec2 pixel;
uniform float near, far;
float away(vec2 uv) { float d = texture2D(depth, uv).x; return near * far / (far - d * (far - near)); }
vec3 spot(vec2 at) { vec2 uv = (floor(at / pixel + 0.25) + 0.5) * pixel; float z = away(uv); return vec3((uv * 2.0 - 1.0) * vec2(unproject[0][0], unproject[1][1]) * z, -z); }`

const CREVICE = `
varying vec2 vUv;
${DEPTH}
uniform float reach;
uniform vec2 lens;
void main() {
  vec3 here = spot(vUv);
  float z = -here.z;
  if (z > 160.0) { gl_FragColor = vec4(1.0); return; }
  vec3 left = here - spot(vUv - vec2(pixel.x, 0.0)), right = spot(vUv + vec2(pixel.x, 0.0)) - here;
  vec3 down = here - spot(vUv - vec2(0.0, pixel.y)), up = spot(vUv + vec2(0.0, pixel.y)) - here;
  vec3 normal = normalize(cross(abs(left.z) < abs(right.z) ? left : right, abs(down.z) < abs(up.z) ? down : up));
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float shut = 0.0;
  for (int i = 0; i < 10; i++) {
    float part = (float(i) + 0.5) / 10.0;
    float angle = turn + float(i) * 2.3999632;
    vec2 at = vUv + vec2(cos(angle), sin(angle)) * part * reach * lens / z;
    vec3 gap = spot(at) - here;
    float span = length(gap);
    shut += max(0.0, dot(normal, gap) / (span + 0.001) - 0.14 - z * 0.001) * smoothstep(reach * 1.6, reach * 0.3, span);
  }
  float tight = 0.0;
  if (z < 7.0) {
    float beside = smoothstep(1.4, 0.6, z);
    float close = mix(0.035 + z * 0.008, 0.02, beside);
    for (int i = 0; i < 10; i++) {
      float part = (float(i) + 0.5) / 10.0;
      float angle = turn + 1.7 + float(i) * 2.3999632;
      vec2 at = vUv + max(vec2(1.5) * pixel, part * close * lens / z) * vec2(cos(angle), sin(angle));
      vec3 gap = spot(at) - here;
      float span = length(gap);
      tight += max(0.0, dot(normal, gap) / (span + 0.0004) - 0.2) * smoothstep(close * 1.8, close * 0.4, span);
    }
    tight *= smoothstep(7.0, 4.0, z) * (1.0 + beside * 0.7);
  }
  float open = clamp(1.0 - shut * 0.26, 0.0, 1.0) * clamp(1.0 - tight * 0.24, 0.12, 1.0);
  gl_FragColor = vec4(mix(open, 1.0, smoothstep(70.0, 160.0, z)));
}`

const BRIGHT = `
varying vec2 vUv;
uniform sampler2D scene;
uniform vec2 pixel;
uniform float floorLight;
void main() {
  vec3 sum = vec3(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec3 color = min(texture2D(scene, vUv + vec2(x, y) * pixel * 1.3).rgb, vec3(12.0));
    float light = max(color.r, max(color.g, color.b));
    sum += color * max(0.0, light - floorLight) / max(light, 0.001);
  }
  gl_FragColor = vec4(sum / 9.0, 1.0);
}`

const SPREAD = `
varying vec2 vUv;
uniform sampler2D scene;
uniform vec2 pixel;
void main() {
  vec3 sum = texture2D(scene, vUv).rgb * 0.2;
  for (int i = 1; i < 7; i++) {
    float weight = 0.4 * exp(-float(i * i) / 14.0) / 2.55;
    sum += (texture2D(scene, vUv + pixel * float(i) * 1.6).rgb + texture2D(scene, vUv - pixel * float(i) * 1.6).rgb) * weight;
  }
  gl_FragColor = vec4(sum, 1.0);
}`

const BLEND = `
varying vec2 vUv;
uniform sampler2D scene, crevice, bloom;
uniform float strength, haze, vivid, depthy;
${DEPTH}
void main() {
  vec3 color = texture2D(scene, vUv).rgb;
  float z = away(vUv), sum = 0.0, weight = 0.0;
  for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) {
    vec2 at = vUv + (vec2(x, y) - 0.5) * pixel;
    float same = exp(-abs(away(at) - z) / (0.02 * z + 0.004) * 2.0);
    sum += texture2D(crevice, at).r * same;
    weight += same;
  }
  float open = weight > 0.0 ? sum / weight : 1.0;
  float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color *= mix(1.0, open, strength * mix(1.0, mix(0.85, 0.6, smoothstep(0.6, 1.4, z)), smoothstep(0.3, 1.2, light)));
  color += texture2D(bloom, vUv).rgb * haze;
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 shown = gl_FragColor.rgb;
  shown = mix(shown, shown * shown * (3.0 - 2.0 * shown), depthy);
  float gray = dot(shown, vec3(0.2126, 0.7152, 0.0722));
  shown = mix(vec3(gray), shown, vivid) + mix(vec3(-0.008, -0.002, 0.012), vec3(0.014, 0.006, -0.012), smoothstep(0.1, 0.8, gray));
  vec2 edge = (vUv - 0.5) * vec2(1.0, 0.85);
  shown *= 1.0 - smoothstep(0.32, 0.85, length(edge)) * 0.42;
  shown += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(shown, 1.0);
}`

function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false }))
}

const texture = () => ({ value: null as THREE.Texture | null })

export class Finish {
  glow = 0.35
  scale = 1
  private size = new THREE.Vector2()
  private frame: THREE.WebGLRenderTarget
  private half = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  private soft = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType }))
  private crevice: FullScreenQuad
  private bright: FullScreenQuad
  private spread: FullScreenQuad
  private blend: FullScreenQuad

  constructor() {
    this.frame = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.frame.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    const depth = () => ({ depth: texture(), unproject: { value: new THREE.Matrix4() }, pixel: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 1500 } })
    this.crevice = pass(CREVICE, { ...depth(), reach: { value: 0.9 }, lens: { value: new THREE.Vector2() } })
    this.bright = pass(BRIGHT, { scene: texture(), pixel: { value: new THREE.Vector2() }, floorLight: { value: 1.6 } })
    this.spread = pass(SPREAD, { scene: texture(), pixel: { value: new THREE.Vector2() } })
    this.blend = pass(BLEND, { ...depth(), scene: texture(), crevice: texture(), bloom: texture(), strength: { value: 0.85 }, haze: { value: 0.35 }, vivid: { value: 0.97 }, depthy: { value: 0.28 } })
  }

  grade(vivid: number, depthy: number) {
    const { uniforms } = this.blend.material as THREE.ShaderMaterial
    uniforms.vivid.value = vivid
    uniforms.depthy.value = depthy
  }

  set smooth(samples: number) {
    if (this.frame.samples === samples) return
    this.frame.samples = samples
    this.frame.dispose()
  }

  private resize(renderer: THREE.WebGLRenderer) {
    const { x, y } = renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(this.scale).round()
    if (x === this.size.x && y === this.size.y) return
    this.size.set(x, y)
    this.frame.setSize(x, y)
    this.half.setSize(Math.ceil(x / 2), Math.ceil(y / 2))
    for (const target of this.soft) target.setSize(Math.ceil(x / 4), Math.ceil(y / 4))
  }

  private run(renderer: THREE.WebGLRenderer, quad: FullScreenQuad, target: THREE.WebGLRenderTarget | null, values: Record<string, unknown>) {
    const { uniforms } = quad.material as THREE.ShaderMaterial
    for (const [name, value] of Object.entries(values)) uniforms[name].value = value
    renderer.setRenderTarget(target)
    quad.render(renderer)
  }

  prepare(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.resize(renderer)
    renderer.setRenderTarget(this.frame)
    const ready = renderer.compileAsync(scene, camera)
    renderer.setRenderTarget(null)
    return ready
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.resize(renderer)
    renderer.info.autoReset = false
    renderer.info.reset()
    const { frame, half, soft, size } = this
    renderer.setRenderTarget(frame)
    renderer.render(scene, camera)
    const shared = { depth: frame.depthTexture, unproject: camera.projectionMatrixInverse, near: camera.near, far: camera.far }
    const { elements } = camera.projectionMatrix
    this.run(renderer, this.crevice, half, { ...shared, pixel: new THREE.Vector2(1 / size.x, 1 / size.y), lens: new THREE.Vector2(elements[0] / 2, elements[5] / 2) })
    const small = new THREE.Vector2(1 / soft[0].width, 1 / soft[0].height)
    this.run(renderer, this.bright, soft[0], { scene: frame.texture, pixel: small })
    this.run(renderer, this.spread, soft[1], { scene: soft[0].texture, pixel: new THREE.Vector2(small.x, 0) })
    this.run(renderer, this.spread, soft[0], { scene: soft[1].texture, pixel: new THREE.Vector2(0, small.y) })
    this.run(renderer, this.blend, null, { ...shared, scene: frame.texture, crevice: half.texture, bloom: soft[0].texture, haze: this.glow, pixel: new THREE.Vector2(1 / half.width, 1 / half.height) })
  }
}
