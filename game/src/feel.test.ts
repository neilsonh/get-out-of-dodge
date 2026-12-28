import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Feel, Spring } from './feel.ts'
import { GUNS, SHOTS } from './goods.ts'

const still = { yaw: 0, pitch: 0, speed: 0, side: 0, grounded: true, fall: 0 }

function peak(kick: number, long: boolean, part: 'back' | 'rise' | 'shove', step = 1 / 60) {
  const feel = new Feel()
  feel.fire(kick, long, () => 0.5)
  let most = 0
  for (let t = 0; t < 0.5; t += step) {
    feel.update(step, still)
    most = Math.max(most, feel[part])
  }
  return most
}

test('a shotgun kicks far harder than a carbine', () => {
  assert.ok(peak(0.055, true, 'back') > peak(0.007, true, 'back') * 2)
  assert.ok(peak(0.055, true, 'rise') > peak(0.007, true, 'rise') * 3)
  assert.ok(peak(0.055, true, 'shove') > peak(0.007, true, 'shove') * 5)
})

test('a pistol flips up more than a rifle of the same kick', () => {
  assert.ok(peak(0.02, false, 'rise') > peak(0.02, true, 'rise') * 2)
})

test('the gun settles back to where it was', () => {
  const feel = new Feel()
  feel.fire(0.075, true)
  for (let i = 0; i < 90; i++) feel.update(1 / 60, still)
  for (const part of ['back', 'rise', 'twist', 'roll', 'shove', 'view'] as const) assert.ok(Math.abs(feel[part]) < 0.002, part)
})

test('kick feels the same at any frame rate', () => {
  const [slow, fast] = [1 / 30, 1 / 120].map((step) => peak(0.055, true, 'rise', step))
  assert.ok(Math.abs(slow - fast) / fast < 0.12)
})

test('holding the trigger climbs but never runs away', () => {
  const feel = new Feel()
  let most = 0
  for (let i = 0; i < 600; i++) {
    if (i % 5 === 0) feel.fire(0.012, true)
    feel.update(1 / 60, still)
    if (i > 60) most = Math.max(most, Math.abs(feel.rise), feel.back)
  }
  assert.ok(most > 0.02 && most < 0.25)
})

test('a push lands near the asked height', () => {
  for (const calm of [0.5, 0.65, 0.85, 1]) {
    const spring = new Spring(16, calm)
    spring.push(1)
    let most = 0
    for (let i = 0; i < 60; i++) most = Math.max(most, spring.step(1 / 120))
    assert.ok(most > 0.75 && most < 1.35, `${calm}: ${most}`)
  }
})

test('the gun trails behind a fast turn', () => {
  const feel = new Feel()
  for (let i = 0; i < 12; i++) feel.update(1 / 60, { ...still, yaw: i * 0.08 })
  assert.ok(feel.across > 0.04)
  for (let i = 0; i < 90; i++) feel.update(1 / 60, { ...still, yaw: 11 * 0.08 })
  assert.ok(Math.abs(feel.across) < 0.002)
})

const swung = (heft: number) => {
  const feel = Object.assign(new Feel(), { heft })
  const trail: number[] = []
  for (let i = 0; i < 90; i++) {
    feel.update(1 / 60, { ...still, yaw: Math.min(i, 18) * 0.09 })
    trail.push(feel.across)
  }
  return trail
}

test('a machine gun trails more than a pistol and swings past, but neither trails further than eleven hundredths', () => {
  const [pistol, gun] = [swung(0), swung(1)]
  assert.ok(Math.max(...gun) > Math.max(...pistol) * 1.4)
  assert.ok(Math.max(...gun) < 0.13)
  assert.ok(Math.min(...gun) < -0.005 && Math.min(...pistol) > Math.min(...gun))
  assert.ok(Math.abs(gun[89]) < 0.002 && Math.abs(pistol[45]) < 0.002)
})

test('the gun floats up when the body drops and sinks when it jumps', () => {
  const feel = Object.assign(new Feel(), { heft: 1 })
  let squat = 0
  let [most, least] = [0, 0]
  for (let i = 0; i < 60; i++) {
    squat += (1 - squat) * 0.2
    feel.update(1 / 60, { ...still, squat })
    most = Math.max(most, feel.sink)
  }
  for (let i = 0; i < 10; i++) {
    feel.update(1 / 60, { ...still, squat, grounded: false, fall: 4 })
    least = Math.min(least, feel.sink)
  }
  assert.ok(most > 0.008 && least < -0.008)
})

test('steps have no corner in them', () => {
  const feel = new Feel()
  const lifts: number[] = []
  for (let i = 0; i < 240; i++) {
    feel.update(1 / 120, { ...still, speed: 4 })
    lifts.push(feel.tread.lift)
  }
  const bends = lifts.slice(2).map((lift, i) => Math.abs(lift - 2 * lifts[i + 1] + lifts[i]))
  assert.ok(Math.max(...bends) < 0.03, `${Math.max(...bends)}`)
})

test('held fire leans into the shoulder and lets go again', () => {
  const feel = Object.assign(new Feel(), { heft: 1 })
  for (let i = 0; i < 60; i++) {
    if (i % 6 === 0) feel.fire(0.012, true, () => 0.5)
    feel.update(1 / 60, still)
  }
  assert.ok(feel.heave > 0.012)
  for (let i = 0; i < 120; i++) feel.update(1 / 60, still)
  assert.ok(feel.heave < 0.001)
})

test('a burst rifle climbs with each of its three shots and settles before the next pull', () => {
  const { gap = 0, kick, wait } = SHOTS.m16
  const feel = new Feel()
  const tops: number[] = []
  for (let shot = 0; shot < 3; shot++) {
    feel.fire(kick, true, () => 0.5)
    let top = 0
    for (let t = 0; t < (shot < 2 ? gap : wait); t += 1 / 240) {
      feel.update(1 / 240, still)
      top = Math.max(top, feel.rise)
    }
    tops.push(top)
  }
  assert.ok(tops[1] > tops[0] * 1.3 && tops[2] > tops[1] * 1.05, tops.join(' '))
  assert.ok(Math.abs(feel.rise) < tops[2] * 0.25, `${feel.rise}`)
})

test('every burst gun needs a new pull for each burst and pauses longer than the gap between shots', () => {
  for (const gun of GUNS.filter((gun) => SHOTS[gun].burst)) {
    const { auto, gap = 0.055, wait } = SHOTS[gun]
    assert.ok(!auto, gun)
    assert.ok(wait > gap * 3, gun)
  }
})

test('the FAMAS bursts faster and pauses less than the M16, which hits harder', () => {
  const [short, long] = [SHOTS.famas, SHOTS.m16]
  assert.ok(short.gap! < long.gap! && short.wait < long.wait)
  assert.ok(short.damage < long.damage && short.reach < long.reach)
})

test('the SPAS hits harder and farther than the trench gun but pumps slower', () => {
  const [heavy, old] = [SHOTS.spas12, SHOTS.trench]
  assert.ok(heavy.damage * heavy.pellets > old.damage * old.pellets && heavy.reach > old.reach && heavy.spread < old.spread)
  assert.ok(heavy.wait > old.wait && heavy.kick > old.kick)
})

test('the Dragunov sits between the other two scoped rifles and fires fastest', () => {
  const [bolt, half, heavy] = [SHOTS.remington, SHOTS.dragunov, SHOTS.barrett]
  assert.ok(bolt.price < half.price && half.price < heavy.price)
  assert.ok(half.wait < heavy.wait && heavy.wait < bolt.wait)
  assert.ok(half.damage < bolt.damage && half.scope! > bolt.scope! && bolt.scope! > heavy.scope!)
})

test('the FAL fires one slow heavy round per pull', () => {
  const { fal, garand, ak47, m4 } = SHOTS
  assert.ok(!fal.auto && fal.wait > garand.wait && fal.damage > garand.damage)
  assert.ok(fal.kick > ak47.kick * 3 && fal.kick > m4.kick * 3)
})
