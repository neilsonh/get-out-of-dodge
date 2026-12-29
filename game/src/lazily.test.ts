import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finish, lazily } from './lazily.ts'

test('a thing is made once, when first asked for, and only made things are listed', () => {
  const asked: string[] = []
  const { made, drop, has } = lazily(['colt', 'uzi', 'aug'], (name) => (asked.push(name), { name }))
  assert.deepEqual(Object.values(made), [])
  assert.equal(made.uzi, made.uzi)
  assert.deepEqual([asked, Object.keys(made), has('uzi'), has('colt')], [['uzi'], ['uzi'], true, false])
  drop('uzi')
  assert.deepEqual([Object.keys(made), has('uzi')], [[], false])
  assert.equal(made.uzi.name, 'uzi')
  assert.deepEqual(asked, ['uzi', 'uzi'])
})

test('work in steps ends with the same answer when it is wanted at once', () => {
  const steps = (function* () {
    yield
    yield
    return 7
  })()
  steps.next()
  assert.equal(finish(steps), 7)
})
