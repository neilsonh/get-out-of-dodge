import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { goalNear, remaining } from './pursuit.ts'
import { network } from './routes.ts'
import { Traffic, type Mover, type Scene } from './traffic.ts'
import type { Point, Road } from './town.ts'

const street = (points: Point[]): Road => ({ points, name: 'Main', kind: 'residential', width: 9, oneway: false })
const spots = [-300, -200, -100, 0, 100, 200, 300]
const grid = [-200, -100, 0, 100, 200].flatMap((at) => [street(spots.map((x): Point => [x, at])), street(spots.map((z): Point => [at, z]))])
const scene = (more: Partial<Scene> = {}): Scene => ({ x: 0, z: 0, walkers: [], driven: null, blocked: () => false, hidden: () => true, ...more })
const SIZE = { long: 4.7, half: 0.94 }
const steady = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

function chase(traffic: Traffic, at: (time: number) => Partial<Scene>, seconds = 60) {
  let end: { mover: Mover | null; time: number } | null = null
  let time = 0
  traffic.onArrive = (mover) => (end = { mover, time })
  traffic.onLost = () => (end = { mover: null, time })
  const sent = traffic.dispatch(0, '#fff', SIZE, 2, scene(at(0)))
  for (; sent && !end && time < seconds; time += 1 / 30) traffic.update(1 / 30, scene(at(time)))
  return { sent, end: end as { mover: Mover | null; time: number } | null }
}

test('the way to someone gets shorter with every turn taken', () => {
  const { ways } = network(grid, null, 600)
  const goal = goalNear(ways, 40, 3)!
  ways.forEach((way, i) => {
    if (!way.next.length || goal.spots.has(i) || goal.toll[i] === Infinity) return
    const next = way.next.reduce((a, b) => (goal.toll[b] < goal.toll[a] ? b : a))
    assert.ok(Math.abs(remaining(ways, goal, i, 0) - way.long - goal.toll[next]) < 0.001)
  })
})

test('a police car drives up and stops near you', () => {
  for (let seed = 1; seed < 12; seed++) {
    const traffic = new Traffic(network(grid, null, 600), [SIZE], ['#fff'], steady(seed * 91))
    traffic.calm = false
    const { end } = chase(traffic, () => ({ x: 40, z: 6 }))
    assert.ok(end?.mover, `${seed}`)
    const away = Math.hypot(end.mover.x - 40, end.mover.z - 6)
    assert.ok(away < 24 && away > 3 && end.time < 40, `${seed} ${away} ${end.time}`)
  }
})

test('a police car keeps after a moving car and stops once it does', () => {
  const traffic = new Traffic(network(grid, null, 600), [SIZE], ['#fff'], steady())
  traffic.calm = false
  const { end } = chase(traffic, (time) => {
    const x = -250 + Math.min(time, 25) * 14
    return { x, z: 2, driven: { x, z: 2, angle: Math.PI / 2, ...SIZE, speed: time < 25 ? 14 : 0 } }
  }, 80)
  assert.ok(end?.mover && end.time > 24, JSON.stringify(end))
})

const TOWNS = '../towns'
for (const name of existsSync(TOWNS) ? readdirSync(TOWNS).filter((name) => existsSync(`${TOWNS}/${name}/town.json`)) : []) {
  test(`police cars reach people in ${name}`, () => {
    const data = JSON.parse(readFileSync(`${TOWNS}/${name}/town.json`, 'utf8'))
    const lots = existsSync(`${TOWNS}/${name}/lots.json`) ? JSON.parse(readFileSync(`${TOWNS}/${name}/lots.json`, 'utf8')) : null
    const net = network(data.roads, lots, data.size)
    const chance = steady(3)
    let [sent, came, late] = [0, 0, 0]
    for (let i = 0; i < 25; i++) {
      const traffic = new Traffic(net, [SIZE], ['#fff'], chance)
      traffic.calm = false
      const [x, z] = [(chance() - 0.5) * data.size * 0.8, (chance() - 0.5) * data.size * 0.8]
      const run = chase(traffic, () => ({ x, z }), 50)
      sent += Number(run.sent !== null)
      came += Number(Boolean(run.end?.mover))
      late = Math.max(late, run.end?.time ?? 50)
    }
    if (process.env.SHOW) console.log(name, 'sent', sent, 'came', came, 'slowest', late.toFixed(0))
    assert.ok(came >= sent * 0.8, `${came} of ${sent}`)
  })
}
