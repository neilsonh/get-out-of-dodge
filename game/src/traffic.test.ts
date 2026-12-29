import assert from 'node:assert/strict'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'
import { overlaps } from './crowd.ts'
import { CYCLE, laneCenters, network, shade } from './routes.ts'
import { ROAD, Traffic, type Scene } from './traffic.ts'
import type { Point, Road } from './town.ts'

const street = (points: Point[], kind = 'residential', width = 9, oneway = false): Road => ({ points, name: 'Main', kind, width, oneway })
const block = (kind = 'residential') => {
  const lines: Road[] = []
  for (const at of [-200, -100, 0, 100, 200]) {
    const spots = [-300, -200, -100, 0, 100, 200, 300]
    lines.push(street(spots.map((x): Point => [x, at]), kind), street(spots.map((z): Point => [at, z])))
  }
  return lines
}
const DESIGNS = [{ long: 4.7, half: 0.92 }]
const scene = (more: Partial<Scene> = {}): Scene => ({ x: 0, z: 0, walkers: [], driven: null, blocked: () => false, hidden: () => true, ...more })
const steady = () => {
  let seed = 7
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

test('cars keep right on a two-way street and never sit on the center line', () => {
  for (const width of [7, 9, 12, 18, 24]) assert.ok(laneCenters({ width, oneway: false }, false).every((at) => at > 0.9))
  assert.equal(laneCenters({ width: 12, oneway: true }, false).length, 3)
})

test('the two sides of a junction are never both green', () => {
  for (let time = 0; time < CYCLE * 2; time += 0.5) assert.ok(shade(time, 0, 5) !== 'green' || shade(time, 1, 5) === 'red')
})

test('every way leads somewhere or off the map', () => {
  const { ways } = network([...block(), street([[0, 0], [0, 0.5], [30, 40]])], null, 600)
  const alive = ways.filter(({ next, exit }) => next.length || exit)
  assert.ok(alive.length > 100)
  for (const way of alive) for (const next of way.next) assert.ok(ways[next].next.length || ways[next].exit)
})

test('cars round corners without piling up', () => {
  const traffic = new Traffic(network(block('primary'), null, 600), DESIGNS, ['#fff'], steady())
  traffic.fill(scene())
  assert.ok(traffic.movers.length >= 15)
  let hits = 0
  let far = 0
  for (let i = 0; i < 3000; i++) {
    traffic.update(1 / 30, scene())
    for (const mover of traffic.movers) far += mover.speed / 30
    traffic.movers.forEach((one, k) => traffic.movers.slice(k + 1).forEach((other) => (hits += Number(overlaps(one, other)))))
  }
  assert.ok(far > 5000, `${far}`)
  assert.ok(hits < 90, `${hits}`)
})

test('a car stops for someone in its lane', () => {
  const traffic = new Traffic(network([street([[-300, 0], [300, 0]], 'primary')], null, 600), DESIGNS, ['#fff'], steady())
  traffic.fill(scene())
  const mover = traffic.movers[0]
  traffic.movers = [mover]
  const walker = { x: mover.x + Math.sin(mover.angle) * 40, z: mover.z + Math.cos(mover.angle) * 40, wide: 0.5 }
  let least = Infinity
  for (let i = 0; i < 300; i++) {
    traffic.calm = true
    traffic.update(1 / 30, scene({ walkers: [walker], hidden: () => false, x: walker.x, z: walker.z }))
    least = Math.min(least, Math.hypot(mover.x - walker.x, mover.z - walker.z))
  }
  assert.ok(mover.speed < 0.3 && least > mover.long / 2 + 0.5, `${mover.speed} ${least}`)
})

test('the streets empty once the round starts', () => {
  const traffic = new Traffic(network(block(), null, 600), DESIGNS, ['#fff'], steady())
  traffic.fill(scene())
  traffic.calm = false
  for (let i = 0; i < 900; i++) traffic.update(1 / 30, scene())
  assert.equal(traffic.movers.length, 0)
})

test('a signal shows green to the lane it holds', () => {
  const signals: [number, number, number, number, number][] = [[7, 7, Math.PI, 5, 1], [-7, 7, Math.PI / 2, 5, 1], [7, -7, -Math.PI / 2, 5, 1], [-7, -7, 0, 5, 1]]
  const { ways, lamps } = network(block(), { signals, parked: [] }, 600)
  let checked = 0
  for (const { gate, points } of ways) {
    if (!gate?.light) continue
    const [a, b] = points.slice(-2)
    const angle = Math.atan2(b[0] - a[0], b[1] - a[1])
    signals.forEach(([, , faces], i) => {
      if (Math.cos(faces - angle) < 0.9) return
      checked++
      assert.deepEqual(lamps[i], gate.light)
    })
  }
  assert.equal(checked, 4)
})

const TOWNS = '../towns'
for (const name of existsSync(TOWNS) ? readdirSync(TOWNS).filter((name) => existsSync(`${TOWNS}/${name}/town.json`)) : []) {
  test(`traffic flows in ${name}`, () => {
    const data = JSON.parse(readFileSync(`${TOWNS}/${name}/town.json`, 'utf8'))
    const lots = existsSync(`${TOWNS}/${name}/lots.json`) ? JSON.parse(readFileSync(`${TOWNS}/${name}/lots.json`, 'utf8')) : null
    const traffic = new Traffic(network(data.roads, lots, data.size), DESIGNS, ['#fff'], steady())
    traffic.fill(scene())
    let [hits, moved, seconds, stuck] = [0, 0, 0, 0]
    for (let i = 0; i < 1800; i++) {
      traffic.update(1 / 20, scene())
      for (const mover of traffic.movers) {
        moved += mover.speed / 20
        seconds += 1 / 20
        stuck = Math.max(stuck, mover.still)
      }
      if (i % 4 === 0) traffic.movers.forEach((one, k) => traffic.movers.slice(k + 1).forEach((other) => (hits += Number(overlaps(one, other)))))
    }
    if (process.env.SHOW) console.log(name, traffic.movers.length, 'pace', (moved / seconds).toFixed(1), 'overlaps', hits, 'longest stop', stuck.toFixed(0))
    if (traffic.movers.length < 5) return
    assert.ok(moved / seconds > 2.5, `${moved / seconds}`)
    assert.ok(hits < 90, `${hits}`)
  })
}

test('a car that has just driven off the map no longer holds up a junction', () => {
  const traffic = new Traffic(network(block('primary'), null, 600), DESIGNS, ['#fff'], steady())
  traffic.fill(scene())
  const { ways } = network(block('primary'), null, 600)
  const from = ways.findIndex(({ gate, next }) => gate && next.length)
  const [mover, gone] = traffic.movers
  Object.assign(mover, { route: [from, ways[from].next[0]], along: 0 })
  gone.route = []
  traffic.movers = [mover, gone]
  assert.doesNotThrow(() => traffic['may'](mover, ways[from], ways[from].next[0]))
})

test('highway cars are seen far off, keep up their speed and never pop up close by', () => {
  const highway = { pace: 31, shoulders: [1.2, 2.8] as [number, number] }
  const line = (x: number, up: boolean): Road => ({ points: Array.from({ length: 31 }, (_, i): Point => [x, (i * 100 - 1500) * (up ? 1 : -1)]), name: 'I 1', kind: 'trunk', width: 11.4, oneway: true, highway })
  const traffic = new Traffic(network([line(0, true), line(-30, false)], null, 3200), DESIGNS, ['#fff'], steady(), ROAD)
  let z = -1000
  const view = () => scene({ x: 0, z, hidden: (_, pz) => pz < z, driven: { x: 0, z, angle: 0, long: 4.7, half: 0.92, speed: 36 } })
  traffic.fill(view())
  assert.ok(traffic.movers.length >= 12)
  assert.ok(traffic.movers.every((mover) => Math.hypot(mover.x, mover.z - z) >= 40))
  const known = new Set(traffic.movers.map(({ id }) => id))
  let [slow, all] = [0, 0]
  for (let i = 0; i < 1500; i++) {
    z += 36 / 30
    traffic.update(1 / 30, view())
    for (const mover of traffic.movers) {
      if (!known.has(mover.id)) assert.ok(mover.z < z || Math.hypot(mover.x, mover.z - z) > 320)
      known.add(mover.id)
      all++
      slow += Number(mover.speed < 15)
    }
  }
  assert.ok(known.size > 30)
  assert.ok(slow / all < 0.05)
})
