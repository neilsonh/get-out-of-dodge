import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SHOTS, type Trade } from './goods.ts'
import { headlines, luckOf, promised, TOWN, type Store } from './headlines.ts'
import { PRICES } from './odds.ts'
import { drive, milesApart } from './places.ts'

const from = { lon: -111, lat: 45 }
const trip = { gas: 150, from, leaving: true }
const TRADES: Trade[] = ['guns', 'outdoors', 'pawn', 'mart', 'gas', 'army', 'surplus']
const luck = luckOf('stores')
const stores: Store[] = Array.from({ length: 900 }, (_, i) => ({ trade: TRADES[i % 50 === 0 ? 5 : i % 40 === 0 ? 6 : Math.floor(luck() * 5)], name: `Store ${i}`, lon: from.lon + (luck() - 0.5) * 8, lat: from.lat + (luck() - 0.5) * 6 }))

test('the same run always advertises the same guns, whatever order the stores arrive in', () => {
  assert.deepEqual(headlines(7, stores, trip), headlines(7, [...stores].reverse(), trip))
  assert.notDeepEqual(headlines(7, stores, trip), headlines(8, stores, trip))
})

test('one gun per town, only where the gas reaches, and never the square being left', () => {
  const all = headlines(7, [...stores, { trade: 'army', name: 'Here', lon: from.lon + 0.002, lat: from.lat }], trip)
  assert.ok(all.length > 50)
  for (const one of all) {
    assert.ok(drive(trip, one).open && one.name !== 'Here' && one.trade !== 'gas')
    assert.ok(all.every((other) => other === one || milesApart(other, one) >= TOWN))
  }
})

test('army places are only advertised off route, and rarely', () => {
  const near = (trade: Trade, i: number): Store => ({ trade, name: trade, lon: -110 + i * 0.01, lat: 45 })
  assert.deepEqual(headlines(3, (['mart', 'pawn', 'guns', 'army'] as Trade[]).map(near), trip).map(({ trade }) => trade), ['guns'])
  const army = (cost: number) => Array.from({ length: 200 }, (_, seed) => headlines(seed, [near('army', 0)], trip, [], () => cost).length).reduce((a, b) => a + b)
  assert.equal(army(0), 0)
  assert.ok(army(60) > 0 && army(60) < 20)
  assert.deepEqual(headlines(3, (['mart', 'pawn', 'guns'] as Trade[]).map(near), trip).map(({ trade }) => trade), ['guns'])
})

test('headlines vary, so a near town often beats the edge of the range', () => {
  let nearer = 0
  for (let seed = 0; seed < 60; seed++) {
    const all = headlines(seed, stores, trip).map((one) => ({ ...one, away: milesApart(from, one) }))
    assert.ok(new Set(all.map(({ gun }) => gun)).size > 10)
    const far = all.reduce((a, b) => (b.away > a.away ? b : a))
    if (all.some(({ away, gun }) => away < 50 && SHOTS[gun].price > SHOTS[far.gun].price)) nearer++
  }
  assert.ok(nearer > 30)
})

test('only dropping in around the store itself gets its promise', () => {
  const [one] = headlines(7, stores, trip)
  assert.equal(promised({ lon: one.lon, lat: one.lat + 0.003 }, [one]), one)
  assert.equal(promised({ lon: one.lon, lat: one.lat + 0.05 }, [one]), null)
  assert.equal(promised(from, []), null)
})

test('a prize gun is always one no ordinary sign offers, and clears the signs around it', () => {
  const prize = { lon: from.lon + 0.6, lat: from.lat + 0.4 }
  for (let seed = 0; seed < 40; seed++) {
    const [first, ...rest] = headlines(seed, stores, trip, [prize])
    assert.deepEqual([first.lon, first.lat], [prize.lon, prize.lat])
    assert.ok(SHOTS[first.gun].price >= PRICES.prize)
    assert.ok(rest.every((one) => milesApart(one, prize) >= TOWN))
    for (const { gun, trade } of rest) if (!['army', 'surplus'].includes(trade)) assert.ok(SHOTS[gun].price >= PRICES.decent && SHOTS[gun].price <= PRICES.ordinary, gun)
  }
  assert.equal(headlines(1, [], trip, [{ lon: -80, lat: 40 }]).length, 0)
})
