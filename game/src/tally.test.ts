import assert from 'node:assert/strict'
import { test } from 'node:test'
import { none, rows, seeded, slow, stages, type Frame } from './tally.ts'

const frame = (part: string, ms: number, spent: Partial<Frame['spent']>): Frame => ({ part, ms, spent: { ...none(), ...spent }, sent: 0, programs: 0 })
const steady = Array.from({ length: 50 }, () => frame('walk', 8, { drawing: 5, gpu: 3 }))

test('a part reports its median, its worst frame and how many were late', () => {
  const [walk] = rows([...steady, frame('walk', 60, { drawing: 5, shaders: 52, gpu: 3 })])
  assert.equal(walk.median, 8)
  assert.equal(walk.worst, 60)
  assert.equal(walk.late, 1)
})

test('a slow frame is blamed on what grew, not on what is always large', () => {
  const heavy = Array.from({ length: 50 }, () => frame('round', 20, { drawing: 18, gpu: 2 }))
  const [worst] = slow([...heavy, frame('round', 32, { drawing: 18, pictures: 12, gpu: 2 })])
  assert.equal(worst.cause, 'pictures')
  assert.equal(worst.extra, 12)
})

test('frames on time are not listed as slow', () => assert.deepEqual(slow(steady), []))

test('stages run from the end of the one before', () => {
  const marks = [{ name: 'files', startTime: 100 }, { name: 'ground', startTime: 250 }]
  assert.deepEqual(stages(marks, ['files', 'missing', 'ground']), [{ name: 'files', ms: 100 }, { name: 'ground', ms: 150 }])
})

test('the same seed gives the same run', () => {
  const [a, b] = [seeded(7), seeded(7)]
  for (let i = 0; i < 20; i++) assert.equal(a(), b())
})
