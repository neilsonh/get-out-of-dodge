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

test('a turn comes by itself when no frame is drawn', async () => {
  start()
  const done: string[] = []
  await Promise.all([turn().then(() => done.push('a')), turn().then(() => done.push('b'))])
  assert.deepEqual(done, ['a', 'b'])
  const last = turn().then(() => done.push('c'))
  next()
  await last
  assert.equal(done.length, 3)
})
