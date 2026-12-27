import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CYCLE, GREEN, YELLOW } from './routes'
import type { Ground, Lots } from './town'

const HIGH = 5.9
const LIGHTS = ['#ff2a1c', '#ffb01c', '#2cf07a']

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

export function addSignals(scene: THREE.Scene, signals: Lots['signals'], ground: Ground, lamps: { side: number; offset: number }[]) {
  const time = { value: 0 }
  if (!signals.length) return time
  const steel: THREE.BufferGeometry[] = []
  const frames: THREE.BufferGeometry[] = []
  const lights: THREE.BufferGeometry[] = []
  signals.forEach(([x, z, angle, arm, lanes], k) => {
    const { side, offset } = lamps[k]
    const move = new THREE.Matrix4().makeRotationY(angle).setPosition(x, ground.at(x, z) + 0.05, z)
    const lift = arm * 0.035
    const beam = new THREE.CylinderGeometry(0.06, 0.11, arm, 10).rotateZ(-Math.PI / 2 + 0.035).translate(arm / 2, HIGH + lift / 2, 0)
    const parts = [new THREE.CylinderGeometry(0.12, 0.17, HIGH + 0.25, 12).translate(0, HIGH / 2, 0), new THREE.CylinderGeometry(0.26, 0.28, 0.24, 12).translate(0, 0.12, 0), beam]
    steel.push(...parts.map((part) => part.toNonIndexed().applyMatrix4(move)))
    const spots = [...Array(lanes)].map((_, i) => arm - 0.4 - i * Math.min(3.4, (arm - 1.6) / Math.max(1, lanes)))
    for (const [at, high] of [...spots.map((spot) => [spot, HIGH - 0.05]), [0.42, 3.1]]) {
      const made = head(at, high)
      frames.push(...made.frame.map((part) => part.applyMatrix4(move)))
      made.lights.forEach((part, i) => {
        const turns = Array.from({ length: part.getAttribute('position').count }, () => [offset - (side * CYCLE) / 2, i]).flat()
        lights.push(part.applyMatrix4(move).setAttribute('turn', new THREE.Float32BufferAttribute(turns, 2)))
      })
    }
  })
  const add = (geometry: THREE.BufferGeometry[], material: THREE.Material, cast: boolean) => {
    const mesh = new THREE.Mesh(mergeGeometries(geometry), material)
    mesh.castShadow = cast
    scene.add(mesh)
  }
  add(steel, new THREE.MeshStandardMaterial({ color: '#8d9296', roughness: 0.5, metalness: 0.55 }), true)
  add(frames, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), true)
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true })
  lamp.color.setScalar(1.8)
  lamp.onBeforeCompile = (shader) => {
    shader.uniforms.time = time
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec2 turn;\nuniform float time;\nvarying float vLit;\nvoid main() {').replace(
      '#include <color_vertex>',
      `#include <color_vertex>
      float at = mod(time + turn.x, ${CYCLE.toFixed(1)});
      float shown = at < ${GREEN.toFixed(1)} ? 2.0 : at < ${(GREEN + YELLOW).toFixed(1)} ? 1.0 : 0.0;
      vLit = abs(shown - turn.y) < 0.5 ? 1.0 : 0.09;`,
    )
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vLit;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vLit;')
  }
  add(lights, lamp, false)
  return time
}
