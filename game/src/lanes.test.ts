import assert from 'node:assert/strict'
import { test } from 'node:test'
import { laneMarks } from './lanes.ts'

test('a narrow street only has its center line', () => {
  const marks = laneMarks({ width: 9 }, false)
  assert.equal(marks.length, 2)
  assert.ok(marks.every(({ yellow, dashed }) => yellow && !dashed))
})

test('a wide road gets a turn lane and dashed lanes on both sides', () => {
  const marks = laneMarks({ width: 24 }, false)
  assert.equal(marks.filter(({ yellow }) => yellow).length, 4)
  const lanes = marks.filter(({ yellow, dashed }) => !yellow && dashed).map(({ at }) => at)
  assert.equal(lanes.filter((at) => at > 0).length, lanes.filter((at) => at < 0).length)
  assert.ok(lanes.length >= 4)
})

test('one half of a divided road has no line for oncoming traffic', () => {
  const marks = laneMarks({ width: 15, oneway: true }, false)
  assert.deepEqual(marks.filter(({ yellow }) => yellow).map(({ at }) => Math.sign(at)), [-1])
  assert.equal(marks.filter(({ dashed }) => dashed).length, 3)
})

test('curb parking is marked off', () => {
  assert.ok(laneMarks({ width: 16 }, true).some(({ at, dashed }) => !dashed && Math.abs(at - 5.6) < 0.01))
})
