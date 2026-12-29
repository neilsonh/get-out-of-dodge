import * as THREE from 'three'
import { turn } from './turns'

const FULL = 0.5e6

let renderer: THREE.WebGLRenderer | null = null
const target = new THREE.WebGLRenderTarget(1, 1)
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera()
const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }))
mesh.frustumCulled = false
scene.add(mesh)

export function shapes(body: THREE.Object3D) {
  const found = new Set<THREE.BufferGeometry>()
  body.traverse((node) => {
    if (node instanceof THREE.Mesh && !Object.keys(node.geometry.morphAttributes).length) found.add(node.geometry)
  })
  return [...found]
}

const bytes = ({ attributes, index }: THREE.BufferGeometry) => [...Object.values(attributes), ...(index ? [index] : [])].reduce((sum, { array }) => sum + array.byteLength, 0)

export function ship(geometry: THREE.BufferGeometry) {
  if (!renderer) return
  const [before, clear] = [renderer.getRenderTarget(), renderer.autoClear]
  mesh.geometry = geometry
  renderer.autoClear = false
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  renderer.setRenderTarget(before)
  renderer.autoClear = clear
}

export async function send(body: THREE.Object3D) {
  let room = 0
  for (const shape of shapes(body)) {
    const size = bytes(shape)
    if (size > room) {
      await turn()
      room = FULL
    }
    room -= size
    ship(shape)
  }
}

export function shipping(drawn: THREE.WebGLRenderer) {
  renderer = drawn
  ship(mesh.geometry)
}
