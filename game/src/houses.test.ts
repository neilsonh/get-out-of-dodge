import assert from 'node:assert/strict'
import { test } from 'node:test'
import { houseStyle, isShop, openings, stories, townColors } from './houses.ts'

const FALLBACK = ['#111111']
const seeds = Array.from({ length: 400 }, (_, i) => i * 251 + 7)

test('every opening stays on its wall and none overlap', () => {
  for (const seed of seeds) {
    for (const area of [20, 140, 900]) {
      for (const height of [2.2, 2.7, 3.8, 6.7, 12.9]) {
        const house = houseStyle({ seed, height, area, slope: seed % 2 })
        for (const length of [2.7, 4, 7.5, 13, 40]) {
          for (const entry of [true, false]) {
            const found = openings(house, 1, length, height, entry)
            found.forEach((one, i) => {
              assert.ok(one.u - one.wide / 2 >= 0 && one.u + one.wide / 2 <= length, `${seed} ${length} ${one.kind}`)
              assert.ok(one.top <= height, `${seed} ${height} ${one.kind}`)
              for (const other of found.slice(i + 1)) {
                const across = Math.abs(one.u - other.u) >= (one.wide + other.wide) / 2
                const apart = one.bottom >= other.top || other.bottom >= one.top
                assert.ok(across || apart, `${seed} ${area} ${length} ${one.kind} ${other.kind}`)
              }
            })
          }
        }
      }
    }
  }
})

test('tall walls get a row of windows on every floor', () => {
  assert.equal(stories(12), 4)
  const house = houseStyle({ seed: 5, height: 12, area: 200, slope: 0 })
  assert.equal(new Set(openings(house, 0, 12, 12, false).filter((one) => one.kind === 'window').map((one) => Math.floor(one.bottom / 2.9))).size, 4)
})

test('houses on one street look different', () => {
  const looks = new Set(seeds.slice(0, 20).map((seed) => JSON.stringify(openings(houseStyle({ seed, height: 3.8, area: 140, slope: 0 }), 0, 11, 3.8, true))))
  assert.ok(looks.size >= 18)
})

test('wall colors come from the town once enough are measured', () => {
  assert.equal(townColors(['#808080'], FALLBACK), FALLBACK)
  const measured = ['#000000', '#101010', '#ffffff', ...Array.from({ length: 13 }, () => '#808080')]
  assert.deepEqual([...new Set(townColors(measured, FALLBACK))], ['#808080'])
})

test('a building with no business is a shop only among other shops', () => {
  assert.equal(isShop(true, 0), true)
  assert.equal(isShop(false, 1), false)
  assert.equal(isShop(false, 2), true)
})

test('a long street wall is never left nearly blank', () => {
  for (const seed of seeds) {
    const house = houseStyle({ seed, height: 3.8, area: 180, slope: 1 })
    const all = openings(house, 0, 16, 3.8, true)
    const found = all.filter((one) => one.kind === 'window')
    assert.ok(found.length >= (all.some((one) => one.kind === 'garage') ? 2 : 3), `${seed} ${found.length}`)
  }
})

test('a long side wall keeps at least two windows', () => {
  for (const seed of seeds) {
    const house = houseStyle({ seed, height: 4.3, area: 136, slope: 1 })
    assert.ok(openings(house, 3, 12.7, 4.3, false).length >= 2, `${seed}`)
  }
})
