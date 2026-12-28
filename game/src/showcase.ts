import * as THREE from 'three'
import type { Part } from './fittings'
import type { Gun } from './goods'
import type { Gunsmith } from './gunsmith'
import { fit } from './parts'

export const [WIDE, TALL] = [320, 168]
const SHARP = 2
const LEAN = 0.32
const TILT = 0.12

const vertexShader = `
varying vec2 at;
varying vec3 facing;
void main() {
  at = uv;
  facing = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const fragmentShader = `
uniform sampler2D skin;
uniform vec3 tint;
uniform float textured;
uniform float gold;
uniform float fresh;
uniform vec3 eye;
varying vec2 at;
varying vec3 facing;
void main() {
  vec3 way = normalize(facing) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 tone = mix(tint, texture2D(skin, at).rgb, textured);
  tone = mix(tone, vec3(0.6, 0.3, 0.045) * (0.12 + 1.05 * sqrt(dot(tone, vec3(0.3333)))), gold);
  float key = max(0.0, dot(way, normalize(vec3(-0.5, 0.75, 0.45))));
  float fill = 0.5 + 0.5 * way.y;
  float gleam = pow(max(0.0, dot(way, normalize(normalize(vec3(-0.5, 0.9, 0.3)) + eye))), 22.0);
  float rim = pow(1.0 - max(0.0, dot(way, eye)), 3.0);
  vec3 lit = tone * (0.5 + 2.1 * key + 0.7 * fill) + gleam * mix(vec3(0.05), vec3(0.75, 0.5, 0.16), gold) + rim * 0.035;
  lit += fresh * vec3(0.78, 0.4, 0.045) * (0.06 + 0.6 * rim + 0.24 * key);
  gl_FragColor = vec4(pow(min(lit, vec3(1.0)), vec3(1.0 / 2.2)), 1.0);
}`

export class Showcase {
  readonly canvas = Object.assign(document.createElement('canvas'), { width: WIDE * SHARP, height: TALL * SHARP })
  private readonly pen = this.canvas.getContext('2d')!
  private readonly target = new THREE.WebGLRenderTarget(WIDE * SHARP, TALL * SHARP, { samples: 4 })
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  private readonly eye = new THREE.Vector3(-Math.cos(LEAN) * Math.cos(TILT), Math.sin(TILT), Math.sin(LEAN) * Math.cos(TILT))
  private readonly blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  private readonly base = new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, uniforms: { skin: { value: null }, tint: { value: new THREE.Color() }, textured: { value: 0 }, gold: { value: 0 }, fresh: { value: 0 }, eye: { value: this.eye } } })
  private readonly paints = new Map<THREE.Material, THREE.ShaderMaterial>()
  private asked = 0

  constructor(private renderer: THREE.WebGLRenderer, private smith: Gunsmith) {
    this.blank.needsUpdate = true
  }

  private painted(from: THREE.Material, gold: boolean, fresh: boolean) {
    const { map, color } = from as THREE.MeshStandardMaterial
    const paint = this.paints.get(from) ?? this.base.clone()
    this.paints.set(from, paint)
    Object.assign(paint.uniforms.skin, { value: map ?? this.blank })
    paint.uniforms.tint.value.copy(color ?? new THREE.Color('#888'))
    paint.uniforms.textured.value = Number(Boolean(map))
    paint.uniforms.gold.value = Number(gold)
    paint.uniforms.fresh.value = Number(fresh)
    paint.uniforms.eye.value = this.eye
    return paint
  }

  async show(gun: Gun, parts: Part[], fresh: Part | null, gold: boolean) {
    const turn = ++this.asked
    if (!this.draw(gun, parts, fresh, gold)) {
      await this.smith.settled()
      if (turn === this.asked) this.draw(gun, parts, fresh, gold)
    }
  }

  private draw(gun: Gun, parts: Part[], fresh: Part | null, gold: boolean) {
    const { renderer, scene, camera, target } = this
    const { body, whole } = this.smith.mock(gun, fresh ? fit(parts, fresh) : parts)
    body.visible = true
    body.position.set(0, 0, 0)
    body.rotation.set(0, 0, 0)
    body.scale.setScalar(1)
    body.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      let fits = false
      for (let up: THREE.Object3D | null = node; up; up = up.parent) fits ||= up.name === fresh
      node.material = this.painted(node.material as THREE.Material, gold && node.name !== 'lens', fits)
    })
    scene.add(body)
    body.updateMatrixWorld(true)
    const across = new THREE.Vector3(Math.sin(LEAN), 0, Math.cos(LEAN)).negate()
    const over = new THREE.Vector3().crossVectors(this.eye, across)
    const [low, high] = [new THREE.Vector2(Infinity, Infinity), new THREE.Vector2(-Infinity, -Infinity)]
    const spot = new THREE.Vector3()
    body.traverseVisible((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const { position } = node.geometry.attributes
      for (let i = 0; i < position.count; i += 3) {
        spot.fromBufferAttribute(position as THREE.BufferAttribute, i).applyMatrix4(node.matrixWorld)
        const seen = new THREE.Vector2(spot.dot(across), spot.dot(over))
        low.min(seen)
        high.max(seen)
      }
    })
    const half = Math.max((high.x - low.x) / 2, (((high.y - low.y) / 2) * WIDE) / TALL) * 1.05
    Object.assign(camera, { left: -half, right: half, top: (half * TALL) / WIDE, bottom: (-half * TALL) / WIDE })
    camera.updateProjectionMatrix()
    const middle = across.clone().multiplyScalar((low.x + high.x) / 2).addScaledVector(over, (low.y + high.y) / 2)
    camera.position.copy(middle).addScaledVector(this.eye, 3)
    camera.lookAt(middle)
    const was = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), clear: renderer.autoClear, shadow: renderer.shadowMap.autoUpdate }
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.autoClear = false
    renderer.render(scene, camera)
    renderer.autoClear = was.clear
    renderer.shadowMap.autoUpdate = was.shadow
    renderer.setRenderTarget(was.target)
    renderer.setClearColor(was.color, was.alpha)
    scene.remove(body)
    void this.copy(this.asked)
    return whole
  }

  private async copy(turn: number) {
    const { width, height } = this.canvas
    const pixels = new Uint8Array(width * height * 4)
    await this.renderer.readRenderTargetPixelsAsync(this.target, 0, 0, width, height, pixels)
    if (turn !== this.asked) return
    const image = this.pen.createImageData(width, height)
    for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4)
    this.pen.putImageData(image, 0, 0)
  }
}
