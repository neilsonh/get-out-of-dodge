import assert from 'node:assert/strict'
import { test } from 'node:test'
import { joined, nameStreets, Taken, type Street } from './naming.ts'

const measure = (text: string) => text.length * 7
const main: Street = { name: 'Main Street', width: 9, points: [[-800, 0], [800, 0]] }
const alley: Street = { name: 'Short Alley', width: 4, points: [[0, 40], [30, 40]] }

test('a long street is named again and again as the map gets closer', () => {
  const count = (scale: number) => nameStreets([main], scale, measure, 14, new Taken()).length
  assert.equal(count(0.3), 1)
  assert.ok(count(2) > count(0.5))
  assert.ok(count(8) > count(2))
})

test('a small alley is only named once there is room for it', () => {
  assert.equal(nameStreets([alley], 0.5, measure, 14, new Taken()).length, 0)
  assert.equal(nameStreets([alley], 4, measure, 14, new Taken()).length, 1)
})

test('names never cover each other', () => {
  const streets = Array.from({ length: 30 }, (_, i): Street => ({ name: `Street ${i}`, width: 8, points: [[-300, i * 9], [300, i * 9 + 40]] }))
  for (const scale of [0.5, 1, 3]) {
    const names = nameStreets(streets, scale, measure, 14, new Taken())
    assert.ok(names.length)
    const middle = names.map(({ at }) => at.map((value) => value * scale))
    for (const [i, a] of middle.entries()) for (const b of middle.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 14 - 1e-9)
  }
})

test('names read left to right whichever way the street was drawn', () => {
  for (const points of [[[0, -300], [10, 300]], [[300, 5], [-300, 0]]] as Street['points'][]) {
    const [{ turn }] = nameStreets([{ name: 'Oak', width: 8, points }], 1, measure, 14, new Taken())
    assert.ok(turn > -Math.PI / 2 && turn <= Math.PI / 2)
  }
})

test('a taken spot stays taken across cells', () => {
  const taken = new Taken()
  taken.add(47, 47, 10)
  assert.equal(taken.free(52, 52, 5), false)
  assert.equal(taken.free(90, 90, 5), true)
})

test('a street mapped block by block is one street, however each block was drawn', () => {
  const block = (points: Street['points'], width = 8): Street => ({ name: 'Elm', width, points })
  const [elm, ...rest] = joined([block([[0, 0], [100, 0]]), block([[200, 0], [100, 0]]), block([[-100, 0], [0, 0]], 5), { ...block([[200, 0], [300, 0]]), name: 'Oak' }])
  assert.equal(rest.length, 1)
  assert.deepEqual([elm.points[0], elm.points[elm.points.length - 1]].map(([x]) => Math.abs(x)).sort((a, b) => a - b), [100, 200])
  assert.equal(elm.points.length, 4)
})
