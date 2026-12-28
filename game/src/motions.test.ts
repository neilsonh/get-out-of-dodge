import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Glide } from './glide.ts'
import { blended, GUARD, HELD, listed, parted, reloading, SWINGS, swung, TROT, WORK, worked, type Feat, type Tool, type Way } from './motions.ts'
import { BLOW, HEAVY, ODD_SHOTS } from './oddments.ts'
import { flexed } from './rigs.ts'

const TALL = Math.tan((34 * Math.PI) / 180)
const WIDE = TALL * 1.6
const STEPS = 240
const FEATS: [Feat, Tool, number][] = [['span', 'crossbow', ODD_SHOTS.crossbow.reload], ['nails', 'nailgun', ODD_SHOTS.nailgun.reload], ['fuel', 'chainsaw', ODD_SHOTS.chainsaw.reload], ['cord', 'chainsaw', 1.3]]

const gap = (a: number[], b: number[]) => Math.hypot(...a.map((value, i) => value - b[i]))
const seen = ([ahead, left, up]: Way) => ahead > 0.2 && Math.abs(left) < ahead * WIDE && Math.abs(up) < ahead * TALL
const shares = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS)

test('both hands stay in view through every swing', () => {
  for (const melee of HEAVY) for (const keys of SWINGS[melee]) for (const share of shares) {
    const { eye } = swung(keys, share)
    assert.ok(seen(eye), `${melee} ${share} ${eye}`)
  }
})

test('every swing starts and ends on guard and never jumps', () => {
  for (const melee of HEAVY) for (const keys of SWINGS[melee]) {
    assert.ok(gap(swung(keys, 0).eye, GUARD[melee].eye) < 1e-9 && gap(swung(keys, 1).eye, GUARD[melee].eye) < 1e-9)
    const step = BLOW[melee].long / STEPS
    let last = swung(keys, 0)
    for (const share of shares.slice(1)) {
      const now = swung(keys, share)
      assert.ok(gap(now.eye, last.eye) / step < 9 && gap(now.body, last.body) / step < 14, `${melee} ${share}`)
      assert.ok(new THREE.Vector3(...now.blade).angleTo(new THREE.Vector3(...last.blade)) / step < 75, `${melee} ${share} turn`)
      last = now
    }
  }
})

test('a swing lands while the weapon is moving fastest', () => {
  for (const melee of HEAVY) {
    const keys = SWINGS[melee][0]
    const speed = (share: number) => new THREE.Vector3(...swung(keys, share + 0.01).blade).angleTo(new THREE.Vector3(...swung(keys, share - 0.01).blade))
    const lands = BLOW[melee].lands / BLOW[melee].long
    assert.ok(Math.max(speed(lands - 0.02), speed(lands)) > 1.5 * speed(0.05), `${melee} ${speed(lands)} ${speed(0.05)}`)
  }
})

test('cutting one move short for another keeps place and pace', () => {
  const glide = new Glide()
  const delta = 1 / 120
  const guard = GUARD.sword
  const at = (step: number) => (step < 40 ? listed(swung(SWINGS.sword[0], step / 62)) : listed(TROT.sword))
  const track = Array.from({ length: 120 }, (_, step) => glide.to(step < 40, at(step), delta))
  for (let i = 38; i < track.length; i++) {
    const [a, b, c] = [track[i - 2], track[i - 1], track[i]].map((row) => parted(row).eye)
    assert.ok(gap(c, b.map((value, k) => 2 * value - a[k])) < 0.012, `${i}`)
  }
  assert.ok(gap(track[119], listed(TROT.sword)) < 1e-9)
  assert.deepEqual(blended(guard, TROT.sword, 0), guard)
})

test('reloads start and finish in the ordinary hold with both hands home', () => {
  for (const [feat, tool] of FEATS) {
    const rest = HELD[tool].ready
    for (const share of [0, 1]) assert.ok(gap(listed(worked(feat, share, rest).stroke), listed(rest)) < 1e-9, feat)
    const { left, right } = WORK[feat]
    for (const track of [left, right]) if (track) {
      assert.equal(track[0][1], 'home')
      assert.deepEqual(track[track.length - 1], [1, 'home'])
      assert.ok(track.every(([share], i) => !i || share > track[i - 1][0]), feat)
    }
  }
})

test('reloads never jump', () => {
  for (const [feat, tool, long] of FEATS) {
    const rest = HELD[tool].ready
    const step = long / STEPS
    let last = worked(feat, 0, rest).stroke
    for (const share of shares.slice(1)) {
      const now = worked(feat, share, rest).stroke
      assert.ok(gap(now.eye, last.eye) / step < 2 && gap(now.blade, last.blade) / step < 9, `${feat} ${share}`)
      last = now
    }
  }
})

test('a hand is on the string lever or the cord whenever it is being pulled', () => {
  for (const [feat, grip] of [['span', 'tool'], ['cord', 'cord'], ['fuel', 'cord']] as const) {
    const { travel } = reloading(feat, 1)
    const track = WORK[feat].right!
    const on = [track.find(([, stop]) => stop === grip)![0], track.findLast(([, stop]) => stop === grip)![0]]
    travel.forEach(([share, value], i) => {
      if (!i || value <= travel[i - 1][1]) return
      assert.ok(travel[i - 1][0] >= on[0] && share <= on[1], `${feat} ${share}`)
    })
  }
})

test('a drawn limb bends back without stretching', () => {
  for (const [axis, long] of [['x', 0.27], ['x', -0.27], ['y', 0.6]] as const) {
    const spots = Array.from({ length: 41 }, (_, i) => flexed(new THREE.Vector3().setComponent(axis === 'x' ? 0 : 1, (long * i) / 40), axis, long, 0.8))
    const length = spots.slice(1).reduce((sum, spot, i) => sum + spot.distanceTo(spots[i]), 0)
    assert.ok(Math.abs(length - Math.abs(long)) < 0.001)
    assert.ok(spots[40].z < -0.3 * Math.abs(long) && Math.sign(spots[40][axis]) === Math.sign(long))
    assert.equal(spots[0].length(), 0)
  }
})

test('changing weapons in the middle of a blend starts the new hold clean', () => {
  const glide = new Glide()
  glide.to('swing', [0, 0], 1 / 60)
  glide.to('guard', [1, 1], 1 / 60)
  glide.forget()
  assert.deepEqual(glide.to('crossbow', [2, 3, 4], 1 / 60), [2, 3, 4])
  assert.deepEqual(glide.to('crossbow', [2, 3, 4], 1 / 60), [2, 3, 4])
})
