import assert from 'node:assert/strict'
import { test } from 'node:test'
import { opened, sealed } from './post.ts'

test('letters arrive as they were sent, with or without cargo', () => {
  const plain = { channel: 'party', from: 'a', to: 'b', letter: { kind: 'here', pose: { x: 1.5 } } }
  assert.deepEqual(opened(sealed(plain).buffer), plain)
  const piece = { channel: 'lobby', from: 'a', letter: { kind: 'piece', part: 2, bytes: Uint8Array.from([1, 2, 255]) } }
  assert.deepEqual(opened(sealed(piece).buffer), piece)
})

test('anything else is thrown away', () => {
  const good = sealed({ channel: 'party', from: 'a', letter: {} })
  const long = good.slice()
  new DataView(long.buffer).setUint32(0, 9999, true)
  for (const bad of ['text', new ArrayBuffer(0), new ArrayBuffer(9), long.buffer, new ArrayBuffer(2 ** 20 + 1), sealed({ channel: 'party', from: 'a', letter: null }).buffer]) assert.equal(opened(bad), null)
})
