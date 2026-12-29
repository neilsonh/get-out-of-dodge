import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { counter, extra, finds, hidden, holding, reachable, small, type Kind, type Stop } from './detours.ts'
import { APART, EXTRA, PLAYABLE, SMALL } from './odds.ts'
import { TANK, type Trade } from './goods.ts'
import { milesApart } from './places.ts'
import { vaguely } from './vague.ts'

const stops: Stop[] = JSON.parse(readFileSync(new URL('./stops.json', import.meta.url), 'utf8'))
const STARTS = { plains: { lon: -100.77, lat: 41.12 }, city: { lon: -87.63, lat: 41.88 }, coast: { lon: -120.3822, lat: 37.985 }, south: { lon: -86.78, lat: 36.16 } }
const KINDS: Kind[] = ['box', 'punch', 'gun']
const stopOf = ({ lon, lat }: { lon: number; lat: number }) => stops.find((stop) => stop[0] === lon && stop[1] === lat)!
const runs = Object.values(STARTS).flatMap((start) => [1, 2, 3].map((seed) => ({ start, seed })))

test('a run always hides the same things, in whatever order the towns come', () => {
  for (const kind of KINDS) {
    assert.deepEqual(finds(5, STARTS.coast, stops, kind), finds(5, STARTS.coast, [...stops].reverse(), kind))
    assert.notDeepEqual(finds(5, STARTS.coast, stops, kind), finds(6, STARTS.coast, stops, kind))
  }
})

test('boxes are only in small towns away from cities', () => {
  for (const { start, seed } of runs) {
    const boxes = finds(seed, start, stops, 'box')
    assert.ok(boxes.length > 5)
    for (const box of boxes) {
      const [, , food] = stopOf(box)
      assert.ok(food >= SMALL.least && food <= SMALL.most && small(stopOf(box), stops))
      assert.ok(milesApart(box, STARTS.city) > SMALL.around)
    }
  }
})

test('no town ever has more than two boxes or Pack-a-Punches within a full tank', () => {
  for (const { start, seed } of runs) {
    for (const kind of ['box', 'punch'] as Kind[]) {
      const all = finds(seed, start, stops, kind)
      for (const [i, one] of all.entries()) for (const other of all.slice(i + 1)) assert.ok(milesApart(one, other) >= APART[kind])
      for (let i = 0; i < stops.length; i += 97) assert.ok(all.filter((find) => milesApart(find, { lon: stops[i][0], lat: stops[i][1] }) <= TANK).length <= 2)
    }
  }
})

test('Pack-a-Punch and prize guns cost a real detour, in towns worth playing', () => {
  for (const { start, seed } of runs) {
    for (const kind of ['punch', 'gun'] as Kind[]) {
      const all = finds(seed, start, stops, kind)
      assert.ok(all.length > 0)
      for (const find of all) {
        const more = extra(start, start, find)
        assert.ok(more >= EXTRA.least && more <= EXTRA.most)
        assert.ok(stopOf(find)[2] >= PLAYABLE && (kind === 'punch' || stopOf(find)[3] > 0))
      }
    }
  }
})

test('nothing out of gas range is offered', () => {
  const from = STARTS.coast
  const trip = { gas: 120, from, leaving: true }
  for (const find of KINDS.flatMap((kind) => finds(3, from, stops, kind)).filter((one) => reachable(trip, one))) assert.ok(milesApart(from, find) <= 120.5 && milesApart(from, vaguely(find)) <= 120.5)
  assert.ok(!reachable(trip, STARTS.city))
})

test('dropping in on a sign gives what it shows, and anywhere else does not', () => {
  for (const { start, seed } of runs) {
    const all = hidden(seed, start, stops)
    for (const find of all) assert.ok(holding(vaguely(find), all).includes(find.kind))
    assert.deepEqual(holding({ lon: -99.5, lat: 47.9 }, [{ kind: 'box', lon: -99.4, lat: 47.9 }]), [])
  }
})

test('Pack-a-Punch sits at one reachable store, not a gun store when there is another', () => {
  const shops = (['guns', 'army', 'meals', 'tools', 'used'] as Trade[]).map((trade, i) => ({ trade, door: [i, 0] as [number, number] }))
  for (let i = 0; i < 10; i++) assert.ok(['tools', 'used'].includes(counter(shops, () => true, () => i / 10)!.trade))
  assert.equal(counter(shops, ([x]) => x === 2, () => 0.5)!.trade, 'meals')
  assert.equal(counter(shops.slice(0, 1), () => true, () => 0.5)!.trade, 'guns')
  assert.equal(counter(shops.map((shop) => ({ ...shop, shut: shop.trade !== 'used' })), () => true, () => 0)!.trade, 'used')
  assert.equal(counter([], () => true, () => 0.5), null)
})
