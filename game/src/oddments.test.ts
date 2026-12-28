import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Darts, type Mark } from './darts.ts'
import { BLOWS, GUNS, Pockets, PUNCHED, RACK, shelve, SHOTS, stock, tradeOf, type Good, type Trade } from './goods.ts'
import { isOddFeed, reloading, SWINGS, swung } from './motions.ts'
import { BLOW, FLIGHT, HEAVY, isOdd, looses, NOISE, ODD, power, pulled, Saw } from './oddments.ts'
import { level, Reload } from './reload.ts'

const sold = (trade: Trade, what: string | null = null) => {
  const shops = [{ trade, what, door: [0, 0] as [number, number], goods: [] as Good[] }]
  shelve(shops, [0, 0])
  return shops[0].goods.flatMap(({ gun, melee }) => gun ?? melee ?? [])
}

test('a bow grows stronger the longer it is drawn, up to full', () => {
  const forces = [0, 0.25, 0.5, 0.75, 1].map((draw) => power(draw).force)
  assert.deepEqual(forces, [...forces].sort((a, b) => a - b))
  assert.ok(forces[1] < 0.35 && forces[4] === 1 && power(1).speed === 1 && power(5).force === 1)
  let [draw, time] = [0, 0]
  while (draw < 1) [draw, time] = [pulled(draw, 1 / 60), time + 1 / 60]
  assert.ok(time > 0.7 && time < 0.9)
})

test('a barely drawn bow does not loose at all', () => {
  assert.equal(looses(0.05), false)
  assert.equal(looses(0.3), true)
})

test('only the bow and the crossbow are silent', () => {
  assert.deepEqual(ODD.filter((gun) => !NOISE[gun]), ['bow', 'crossbow'])
})

test('a saw needs starting, cuts at a steady rate and stops when the tank is dry', () => {
  const saw = new Saw()
  assert.deepEqual(saw.cut(1, true, 100, 0.1), { burnt: 0, bites: 0 })
  saw.start()
  let [fuel, bites, time] = [SHOTS.chainsaw.clip, 0, 0]
  while (saw.running && time < 60) {
    const cut = saw.cut(1 / 60, true, fuel, 0.1)
    fuel -= cut.burnt
    bites += cut.bites
    time += 1 / 60
  }
  assert.equal(fuel, 0)
  assert.ok(time > 11 && time < 13)
  assert.ok(Math.abs(bites - time / 0.1) < 2)
})

test('an idling saw burns no fuel', () => {
  const saw = new Saw()
  saw.start()
  for (let i = 0; i < 600; i++) assert.deepEqual(saw.cut(1 / 60, false, 50, 0.1), { burnt: 0, bites: 0 })
  assert.ok(saw.running && !saw.biting)
})

test('each odd weapon has a reload that ends with both hands home and one load in', () => {
  for (const gun of ODD) {
    const { feed, reload } = SHOTS[gun]
    assert.ok(isOddFeed(feed))
    const { left, right, travel, beats, long } = reloading(feed, reload)
    for (const track of [left, right, travel, beats]) for (let i = 1; i < track.length; i++) assert.ok(track[i][0] >= track[i - 1][0])
    assert.deepEqual([left.at(-1)![1], right.at(-1)![1]], ['home', 'home'])
    assert.equal(beats.filter(([, beat]) => beat === 'in').length, 1)
    assert.ok(beats.at(-1)![0] < long)
    assert.equal(level(travel, long), gun === 'crossbow' ? 1 : 0)
  }
})

test('the crossbow string is caught before the bolt is laid', () => {
  const heard: string[] = []
  const reload = new Reload({ feed: 'span', time: 3.1, count: 1, empty: true, racks: null })
  while (!reload.done) heard.push(...reload.update(1 / 60))
  assert.deepEqual(heard, ['open', 'lift', 'catch', 'fresh', 'in'])
})

test('stores carry only the odd weapons they would have', () => {
  const odd = (trade: Trade, what?: string) => sold(trade, what).filter((name) => isOdd(name) || HEAVY.includes(name as never)).sort()
  assert.deepEqual(odd('pawn'), ['bow', 'guitar', 'sword'])
  assert.deepEqual(odd('used'), ['bow', 'sword'])
  assert.deepEqual(odd('sport'), ['bow', 'crossbow', 'golf'])
  assert.deepEqual(odd('outdoors'), ['bow', 'crossbow', 'golf'])
  assert.deepEqual(odd('tools'), ['chainsaw', 'nailgun'])
  assert.deepEqual(odd('music'), ['guitar'])
  assert.deepEqual([odd('sport', 'shoe_store'), odd('tools', 'tire_shop')], [[], []])
  for (const trade of ['guns', 'army', 'surplus', 'mart', 'gas', 'food', 'meals'] as Trade[]) assert.deepEqual(odd(trade), [])
})

test('a music store is known by its real kind', () => {
  assert.equal(tradeOf('musical_instrument_and_pro_audio_store', 'musical_instrument_store', 'Mountain Music'), 'music')
  assert.equal(tradeOf('music_venue', 'music_venue'), null)
})

test('a store with only odd weapons sells no rifle ammo', () => {
  const tools = RACK.filter(({ gun }) => gun === 'nailgun')
  assert.deepEqual(stock(tools, ['ak47']), tools)
})

test('any of the heavy weapons can replace another and be replaced', () => {
  const pockets = Object.assign(new Pockets(), { money: 99999, melee: 'crowbar' as const })
  const buy = (melee: string) => pockets.buy({ label: melee, price: 1, detail: '', melee: melee as never })
  assert.deepEqual(['bat', 'golf', 'golf', 'sword', 'bat', 'knife', 'guitar'].map(buy), [false, true, false, true, true, false, true])
})

test('odd weapons survive the trip to the next town', async () => {
  const from = Object.assign(new Pockets(), { melee: 'guitar' as const })
  from.take('chainsaw')
  from.take('bow')
  from.tuned.add('bow')
  from.loaded.chainsaw = 37
  const packed = JSON.parse(JSON.stringify({ melee: from.melee, held: from.held, guns: from.guns.map((gun) => ({ gun, loaded: from.loaded[gun], spare: from.spare[gun], tuned: from.tuned.has(gun) })) }))
  assert.deepEqual(packed, { melee: 'guitar', held: 'bow', guns: [{ gun: 'chainsaw', loaded: 37, spare: 400, tuned: false }, { gun: 'bow', loaded: 1, spare: 30, tuned: true }] })
  for (const { gun } of packed.guns) assert.ok(GUNS.includes(gun) && PUNCHED[gun as 'bow'])
  assert.ok(packed.melee in BLOWS)
})

test('every swing lands on a moment it is moving and ends on guard', () => {
  for (const melee of HEAVY) {
    const { long, lands } = BLOW[melee]
    for (const keys of SWINGS[melee]) {
      const [before, after] = [lands - 0.03, lands + 0.03].map((time) => swung(keys, time / long).blade)
      assert.ok(Math.hypot(...before.map((value, i) => value - after[i])) > 0.2, melee)
      swung(keys, 1).body.forEach((value, i) => assert.ok(Math.abs(value - swung(keys, 0).body[i]) < 1e-9))
    }
  }
})

const range = (wall = Infinity, parked = Infinity) => {
  const scene = new THREE.Scene()
  const solid = (_: number, z: number) => z > wall
  return { scene, darts: new Darts<Mark>(scene, { solid, beside: (_, z) => Math.abs(z - wall) < 0.05, floor: () => 0, car: ({ z }) => Math.max(0, parked - z) }, () => new THREE.Object3D()) }
}
const fly = (darts: Darts<Mark>, marks: Mark[] = [], time = 3) => Array.from({ length: time * 60 }, () => darts.update(1 / 60, marks)).flat()

test('a bolt sticks in the wall it meets and stays there', () => {
  const { scene, darts } = range(20)
  darts.shoot('crossbow', new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 0, 1), FLIGHT.crossbow.speed, 500)
  const [hit, ...more] = fly(darts)
  assert.equal(more.length, 0)
  assert.equal(hit.who, null)
  assert.ok(Math.abs(hit.at.z - 20) < 0.25)
  assert.deepEqual([darts.count, scene.children.length], [{ flying: 0, stuck: 1 }, 1])
})

test('a bolt that meets a car stops there and is gone', () => {
  const { scene, darts } = range(20, 8)
  darts.shoot('crossbow', new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 0, 1), FLIGHT.crossbow.speed, 500)
  const hits = fly(darts)
  assert.equal(hits.length, 1)
  assert.ok(Math.abs(hits[0].at.z - 8) < 0.01)
  assert.deepEqual([darts.count, scene.children.length], [{ flying: 0, stuck: 0 }, 0])
})

test('a slow arrow falls short and sticks in the ground', () => {
  const far = (draw: number) => {
    const { darts } = range()
    darts.shoot('bow', new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 0, 1), FLIGHT.bow.speed * power(draw).speed, 100)
    return fly(darts)[0].at.z
  }
  assert.ok(far(0.2) < far(1) * 0.6)
})

test('a nail does not carry far', () => {
  const { darts } = range()
  darts.shoot('nailgun', new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 0.05, 1), FLIGHT.nailgun.speed, 48)
  assert.deepEqual([fly(darts), darts.count.stuck], [[], 0])
})

test('an arrow stays in the cop it hits until he is gone', () => {
  const { darts } = range()
  const bone = new THREE.Object3D()
  const cop = { position: new THREE.Vector3(0, 0, 10), person: { bone: () => bone }, active: true, standing: true } as unknown as Mark
  darts.shoot('bow', new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0, 0, 1), 60, 400)
  const hits = fly(darts, [cop], 1)
  assert.deepEqual([hits.length, hits[0].who, hits[0].force, bone.children.length], [1, cop, 400, 1])
  cop.active = false
  darts.update(1 / 60, [cop])
  assert.deepEqual([bone.children.length, darts.count.stuck], [0, 0])
})

test('old bolts are cleared away so the street never fills up', () => {
  const { darts } = range(5)
  for (let i = 0; i < 120; i++) darts.shoot('nailgun', new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 0, 1), 58, 1)
  fly(darts, [], 1)
  assert.equal(darts.count.stuck, 80)
})
