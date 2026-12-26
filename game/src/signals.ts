import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Ground, Lots } from './town'

const HIGH = 5.9
const LIGHTS = ['#ff2a1c', '#3a2c08', '#0c2c17']

function tinted(geometry: THREE.BufferGeometry, color: string) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry
  const { r, g, b } = new THREE.Color(color)
  plain.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: plain.getAttribute('position').count }, () => [r, g, b]).flat(), 3))
  return plain
}

function head(x: number, y: number) {
  const shade = (at: number) => new THREE.CylinderGeometry(0.17, 0.17, 0.2, 14, 1, true, Math.PI * 0.4, Math.PI * 1.2).rotateX(Math.PI / 2).translate(x, at, -0.24)
  return {
    frame: [
      tinted(new THREE.BoxGeometry(0.62, 1.36, 0.03).translate(x, y, 0), '#0b0c0c'),
      tinted(new THREE.BoxGeometry(0.36, 1.1, 0.24).translate(x, y, -0.02), '#17191a'),
      ...[0.35, 0, -0.35].map((lift) => tinted(shade(y + lift), '#0b0c0c')),
    ],
    lights: LIGHTS.map((color, i) => tinted(new THREE.CircleGeometry(0.145, 18).rotateY(Math.PI).translate(x, y + 0.35 - i * 0.35, -0.145), color)),
  }
}

export function addSignals(scene: THREE.Scene, signals: Lots['signals'], ground: Ground) {
  if (!signals.length) return
  const steel: THREE.BufferGeometry[] = []
  const frames: THREE.BufferGeometry[] = []
  const lights: THREE.BufferGeometry[] = []
  for (const [x, z, angle, arm, lanes] of signals) {
    const move = new THREE.Matrix4().makeRotationY(angle).setPosition(x, ground.at(x, z) + 0.05, z)
    const lift = arm * 0.035
    const beam = new THREE.CylinderGeometry(0.06, 0.11, arm, 10).rotateZ(-Math.PI / 2 + 0.035).translate(arm / 2, HIGH + lift / 2, 0)
    const parts = [new THREE.CylinderGeometry(0.12, 0.17, HIGH + 0.25, 12).translate(0, HIGH / 2, 0), new THREE.CylinderGeometry(0.26, 0.28, 0.24, 12).translate(0, 0.12, 0), beam]
    steel.push(...parts.map((part) => part.toNonIndexed().applyMatrix4(move)))
    const spots = [...Array(lanes)].map((_, i) => arm - 0.4 - i * Math.min(3.4, (arm - 1.6) / Math.max(1, lanes)))
    for (const [at, high] of [...spots.map((spot) => [spot, HIGH - 0.05]), [0.42, 3.1]]) {
      const made = head(at, high)
      frames.push(...made.frame.map((part) => part.applyMatrix4(move)))
      lights.push(...made.lights.map((part) => part.applyMatrix4(move)))
    }
  }
  const add = (geometry: THREE.BufferGeometry[], material: THREE.Material, cast: boolean) => {
    const mesh = new THREE.Mesh(mergeGeometries(geometry), material)
    mesh.castShadow = cast
    scene.add(mesh)
  }
  add(steel, new THREE.MeshStandardMaterial({ color: '#8d9296', roughness: 0.5, metalness: 0.55 }), true)
  add(frames, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), true)
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true })
  lamp.color.setScalar(1.8)
  add(lights, lamp, false)
}
