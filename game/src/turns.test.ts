import assert from 'node:assert/strict'
import { test } from 'node:test'
import { next, start, turn } from './turns.ts'

test('work takes one turn a frame once the game is going', async () => {
  await turn()
  start()
  const done: number[] = []
  for (const i of [1, 2, 3]) void turn().then(() => done.push(i))
  await Promise.resolve()
  assert.deepEqual(done, [])
  for (const expected of [[1], [1, 2], [1, 2, 3], [1, 2, 3]]) {
    next()
    await Promise.resolve()
    assert.deepEqual(done, expected)
  }
})
