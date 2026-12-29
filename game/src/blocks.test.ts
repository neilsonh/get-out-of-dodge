import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { away, Blocks, kept, wanted, type Block, type Raised } from './blocks.ts'
import type { Ledger } from './ledger.ts'
import { BOLD, FINE, THIN } from './mesh.ts'

const block = (x: number, building: number): Block => ({ home: [x, 0], low: [x, 0], high: [x + 100, 100], buildings: [building] })
const now = () => Promise.resolve()

function town(blocks: Block[]) {
  const scene = new THREE.Group()
  const raised: [building: number, level: number][] = []
  const painted: [ledger: Ledger, color: string][] = []
  let disposed = 0
  const raise = async ({ buildings }: Block, level: number): Promise<Raised> => {
    raised.push([buildings[0], level])
    const [body, ledger] = [new THREE.Group(), {} as Ledger]
    const geometry = new THREE.BufferGeometry()
    geometry.addEventListener('dispose', () => disposed++)
    body.add(new THREE.Mesh(geometry))
    body.name = `${buildings[0]}:${level}`
    return { body, ledger, sharpen: () => undefined }
  }
  const standing = () => scene.children.map(({ name }) => name).sort()
  return { made: new Blocks(blocks, scene, raise, now, now), raised, painted, standing, disposed: () => disposed }
}

const calm = () => new Promise((done) => setTimeout(done))

test('a block far away has its walls only, and more as you come near', () => {
  const levels = (gap: number) => [BOLD, THIN, FINE].filter((level) => wanted(level, gap))
  assert.deepEqual(levels(900), [BOLD])
  assert.deepEqual(levels(350), [BOLD, THIN])
  assert.deepEqual(levels(150), [BOLD, THIN, FINE])
})

test('detail stays a while after you walk away, so a step back and forth builds nothing', () => {
  for (const level of [BOLD, THIN, FINE]) for (let gap = 0; gap < 1000; gap += 10) if (wanted(level, gap)) assert.ok(kept(level, gap + 80))
  assert.ok(!kept(FINE, 300) && !kept(THIN, 500) && kept(BOLD, 5000))
})

test('the distance to a block is to its nearest side', () => {
  assert.equal(away(block(0, 0), 50, 50), 0)
  assert.equal(away(block(0, 0), 130, 140), 50)
})

test('walls always stand, and detail comes and goes with you', async () => {
  const { made, standing, disposed } = town([block(0, 0), block(1000, 1)])
  await made.fill(50, 50, now)
  assert.deepEqual(standing(), ['0:0', '0:1', '0:2', '1:0'])
  made.update(1050, 50)
  assert.deepEqual(standing(), ['0:0', '1:0'])
  await calm()
  assert.deepEqual(standing(), ['0:0', '1:0', '1:1', '1:2'])
  assert.equal(disposed(), 2)
})

test('the nearest block is built first, and each part only once', async () => {
  const { made, raised } = town([block(0, 0), block(2100, 1), block(2000, 2)])
  await made.fill(50, 50, now)
  raised.length = 0
  made.update(1990, 50)
  await calm()
  assert.deepEqual(raised, [[2, THIN], [2, FINE], [1, THIN], [1, FINE]])
})

test('pictures and colours put on a block reach parts built later, latest last', async () => {
  const { made, painted } = town([block(0, 0), block(1000, 1)])
  await made.fill(50, 50, now)
  const paint = (color: string) => (ledger: Ledger) => void painted.push([ledger, color])
  made.change(1, 'color', paint('red'))
  made.change(1, 'wall', paint('photo'))
  made.change(1, 'color', paint('blue'))
  painted.length = 0
  made.update(1050, 50)
  await calm()
  assert.deepEqual(painted.map(([, color]) => color), ['photo', 'blue', 'photo', 'blue'])
})
