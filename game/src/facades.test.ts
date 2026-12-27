import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cold, panes, shareFront, styleOf, type Look } from './facades.ts'

const look = (changes: Partial<Look>): Look => ({ height: 6, area: 1000, pitched: false, use: null, tenants: 0, color: null, roll: 0.9, ...changes })

test('a tall building whose photo shows blue glass is a glass tower', () => {
  assert.equal(styleOf(look({ height: 29, color: '#2d3f5e' })), 'glass')
  assert.equal(styleOf(look({ height: 29, color: '#c9b79a' })), 'grid')
  assert.ok(cold('#2d3f5e') && !cold('#8a8a8a'))
})

test('a mapped material settles whether a tall building is glass', () => {
  assert.equal(styleOf(look({ height: 60, material: 'glass', use: 'hotel' })), 'glass')
  assert.equal(styleOf(look({ height: 60, material: 'brick', color: '#2d3f5e' })), 'grid')
})

test('a house never becomes an office', () => {
  assert.equal(styleOf(look({ area: 180, tenants: 2 })), 'home')
  assert.equal(styleOf(look({ area: 1200, pitched: true })), 'home')
})

test('mapped uses win over guesses', () => {
  assert.equal(styleOf(look({ use: 'warehouse', tenants: 1 })), 'warehouse')
  assert.equal(styleOf(look({ use: 'hotel', height: 24, color: '#2d3f5e' })), 'grid')
})

test('a wide low building with a business is a store and without one is a warehouse', () => {
  assert.equal(styleOf(look({ area: 9000, tenants: 1 })), 'store')
  assert.equal(styleOf(look({ area: 9000 })), 'warehouse')
})

test('windows stay on the wall and never overlap', () => {
  for (const style of ['glass', 'ribbon', 'grid'] as const) {
    const found = panes(style, 31, 29)
    assert.ok(found.length > 40)
    for (const { from, to, bottom, top } of found) assert.ok(from >= 0 && to <= 31 && from < to && bottom >= 0 && top <= 29 && bottom < top)
    const row = found.filter(({ bottom }) => bottom === found[0].bottom)
    row.slice(1).forEach((pane, i) => assert.ok(pane.from >= row[i].to))
  }
})

test('tenants share the front in order without crowding', () => {
  const shared = shareFront([{ name: 'B', at: 20 }, { name: 'A', at: 3 }, { name: 'C', at: 28 }, { name: 'D', at: 29 }, { name: 'E', at: 5 }], 30)
  assert.deepEqual(shared.map(({ name }) => name), ['A', 'B', 'C', 'D'])
  shared.slice(1).forEach(({ at }, i) => assert.ok(at - shared[i].at >= 7.4))
})

test('a big place of worship is a hall with tall windows and a small one stays a house', () => {
  assert.equal(styleOf(look({ use: 'temple', height: 35, area: 1700 })), 'hall')
  assert.equal(styleOf(look({ use: 'religious', height: 3, area: 3000, crowned: true })), 'hall')
  assert.equal(styleOf(look({ use: 'church', height: 5, area: 300 })), 'home')
  assert.equal(styleOf(look({ use: 'office', height: 22, crowned: true })), 'ribbon')
  const [first] = panes('hall', 30, 35)
  assert.ok(first.top - first.bottom > 4)
})
