import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Courier, cut, PIECE, parts } from './courier.ts'

const parcel = (long: number, first = 0) => Uint8Array.from({ length: long }, (_, i) => (i * 7 + first) % 251)

test('a town comes over in pieces, even when some get lost', () => {
  const sent = parcel(PIECE * 20 + 5)
  let [now, count] = [0, 0]
  const waiting: number[] = []
  const courier = new Courier('ely', (part) => waiting.push(part))
  for (; !courier.whole && now < 1e6; now += 100) {
    courier.want(now)
    for (const part of waiting.splice(0)) if (++count % 5) courier.take(cut('ely', 'one', sent, part)!, now)
  }
  assert.deepEqual(courier.whole?.parcel, sent)
  assert.equal(courier.share, 1)
})

test('it starts over when the host sends a different parcel', () => {
  const [old, now] = [parcel(PIECE * 3), parcel(PIECE * 3, 9)]
  const courier = new Courier('ely', () => undefined)
  courier.take(cut('ely', 'one', old, 0)!, 0)
  for (let part = 0; part < parts(now.length); part++) courier.take(cut('ely', 'two', now, part)!, 0)
  assert.deepEqual(courier.whole, { parcel: now, mark: 'two' })
})

test('pieces that do not fit are ignored', () => {
  const courier = new Courier('ely', () => undefined)
  const good = cut('ely', 'one', parcel(PIECE + 1), 0)!
  for (const wrong of [{ town: 'x' }, { size: 0 }, { size: 2 ** 40 }, { part: 9 }, { part: -1 }, { bytes: new Uint8Array(3) }]) courier.take({ ...good, ...wrong }, 0)
  assert.equal(courier.share, 0)
  assert.equal(cut('ely', 'one', parcel(10), 1), null)
})
