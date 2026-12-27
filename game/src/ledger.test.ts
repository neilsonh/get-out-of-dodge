import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { COLOR, coatOf, Ledger, shade, Tint, wallOf, type Mark } from './ledger.ts'
import { Chunks, type Vec } from './mesh.ts'

const UP: Vec = [0, 1, 0]
const wall = wallOf(7, 3)
const square = (x: number): [Vec, Vec, Vec, Vec] => [[x, 0, 0], [x + 1, 0, 0], [x + 1, 0, 1], [x, 0, 1]]

function built(parts: { x: number; color: THREE.Color; mark?: Omit<Mark, 'wall'> }[]) {
  const [scene, ledger] = [new THREE.Group(), new Ledger()]
  const chunks = new Chunks(undefined, ledger)
  for (const { x, color, mark } of parts) {
    const draw = () => chunks.at(0, 0).quad(...square(x), UP, color, 1, 0, 1)
    if (mark) ledger.during({ wall, ...mark }, draw)
    else draw()
  }
  chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  const { geometry } = scene.children[0] as THREE.Mesh
  const order = geometry.index!
  const seen = () => {
    const spots = geometry.getAttribute('position')
    const shown = new Set<number>()
    for (let at = 0; at < order.count; at += 3) {
      const corners = [0, 1, 2].map((step) => order.getX(at + step))
      if (new Set(corners).size === 3) shown.add(Math.floor(Math.min(...corners.map((corner) => spots.getX(corner)))))
    }
    return [...shown].sort((a, b) => a - b)
  }
  return { ledger, geometry, seen }
}

const white = new THREE.Color('#ffffff')

test('a picture takes the place of the made-up windows it covers and brings out the wall behind them', () => {
  const { ledger, seen } = built([
    { x: 0, color: white },
    { x: 2, color: white, mark: { part: 'dressing', from: 2, to: 3 } },
    { x: 6, color: white, mark: { part: 'dressing', from: 6, to: 7 } },
    { x: 8, color: white, mark: { part: 'spare', from: 0, to: 10 } },
  ])
  assert.deepEqual(seen(), [0, 2, 6])
  ledger.swap(wall, [0, 4])
  assert.deepEqual(seen(), [0, 6, 8])
  ledger.swap(wall, [0, 10])
  assert.deepEqual(seen(), [0, 8])
})

test('windows above a picture that does not reach the roof stay', () => {
  const { ledger, seen } = built([
    { x: 2, color: white, mark: { part: 'dressing', from: 2, to: 3, low: 4 } },
    { x: 4, color: white, mark: { part: 'dressing', from: 2, to: 3, low: 31 } },
  ])
  ledger.swap(wall, [0, 10], () => 30)
  assert.deepEqual(seen(), [4])
})

test('another wall keeps its windows', () => {
  const { ledger, seen } = built([{ x: 2, color: white, mark: { part: 'dressing', from: 2, to: 3 } }])
  ledger.swap(wallOf(7, 4), [0, 10])
  assert.deepEqual(seen(), [2])
})

test('a wall takes the color seen in its photo and keeps its darker parts darker', () => {
  const coat = new Tint('#ffffff', coatOf(wall))
  const { ledger, geometry } = built([{ x: 0, color: coat }, { x: 2, color: shade(coat, 0.5) }, { x: 4, color: white }])
  ledger.paint(coatOf(wall), new THREE.Color(0.4, 0.2, 0.8))
  const { array, stride } = (geometry.getAttribute('position') as THREE.InterleavedBufferAttribute).data
  const reds = Array.from({ length: array.length / stride }, (_, at) => Math.round(array[at * stride + COLOR] * 100) / 100)
  assert.deepEqual([...new Set(reds)].sort(), [0.2, 0.4, 1])
})
