import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agreed, patched, readHeights, sampler } from './tiff.ts'

function picture(values: number[], wide: number, high: number) {
  const tags = [[256, 3, wide], [257, 3, high], [258, 3, 32], [259, 3, 1], [273, 4, 8], [278, 3, high], [339, 3, 3]]
  const start = 8 + values.length * 4
  const view = new DataView(new ArrayBuffer(start + 2 + tags.length * 12 + 4))
  view.setUint16(0, 0x4949)
  view.setUint16(2, 42, true)
  view.setUint32(4, start, true)
  values.forEach((value, i) => view.setFloat32(8 + i * 4, value, true))
  view.setUint16(start, tags.length, true)
  tags.forEach(([tag, kind, value], i) => {
    const at = start + 2 + i * 12
    view.setUint16(at, tag, true)
    view.setUint16(at + 2, kind, true)
    view.setUint32(at + 4, 1, true)
    if (kind === 3) view.setUint16(at + 8, value, true)
    else view.setUint32(at + 8, value, true)
  })
  return view.buffer
}

test('heights come out of a picture and are mixed between its cells', () => {
  const heights = readHeights(picture([10, 20, 30, 40], 2, 2))
  assert.deepEqual([...heights.values], [10, 20, 30, 40])
  const at = sampler(heights, 100)
  assert.ok(Math.abs(at(0, 0) - 25) < 0.1)
  assert.ok(Math.abs(at(-25, -25) - 10) < 0.1)
})

test('missing heights take the lowest known one', () => {
  assert.deepEqual([...patched({ wide: 2, high: 1, values: new Float32Array([-9999, 12]) }).values], [12, 12])
})

test('anything else is refused', () => {
  assert.throws(() => readHeights(new TextEncoder().encode('<html>a page of text</html>').buffer))
})

test('the three height maps never disagree when one of them is missing', () => {
  const [close, wide, whole, made] = [1, 2, 3, 4].map((height) => () => height)
  const heights = (...given: [typeof close | null, typeof close | null, typeof close | null]) => {
    const { wild, nearby, distant, surveyed } = agreed(...given, made)
    return [wild(), nearby(), distant(), surveyed]
  }
  assert.deepEqual(heights(close, wide, whole), [1, 2, 3, true])
  assert.deepEqual(heights(null, wide, whole), [2, 2, 3, true])
  assert.deepEqual(heights(null, null, whole), [3, 3, 3, true])
  assert.deepEqual(heights(close, wide, null), [4, 4, 0, false])
})
