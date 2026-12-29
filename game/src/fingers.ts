import * as THREE from 'three'
import type { Grip } from './grips.ts'
import { depth, shell, solidifying, type Solid } from './touch.ts'

export interface Section {
  y: number
  wide: number
  tall: number
}

export interface Hold {
  frame: THREE.Matrix4
  section: Section
  palm: THREE.Vector3
  along: THREE.Vector3
  across: THREE.Vector3
  thumb: THREE.Vector3
  trigger?: THREE.Vector3
  slides?: boolean
  solid?: () => Solid
  over?: Hold
  grip?: Grip
}

const SQUARE = 4
const THICK = 0.017
const PAD = 0.009
const SLIM = 0.009
const STEPS = 22
const MOST = [1.35, 1.75, 1.15]
const TIP = [0.022, 0.026]
const ENDS = [0.0195, 0.0175, 0.018, 0.0175, 0.0155]
const FLESH = [[0.0098, 0.0094, 0.0082], [0.0092, 0.0087, 0.0074], [0.0095, 0.009, 0.0076], [0.009, 0.0084, 0.0072], [0.0082, 0.0074, 0.0062]]
const PRESS = 0.0008
const ROUND = new THREE.Vector3(0.64, 0, 0.77)
const SHARES = [0.2, 0.45, 0.72, 1]
const BEND = new THREE.Vector3(0, 0, 1)
const SPREAD = new THREE.Vector3(0, 1, 0)

export function apart(x: number, y: number, { y: middle, wide, tall }: Section) {
  const [p, q] = [Math.abs(x) / wide, Math.abs(y - middle) / tall]
  const reach = (p ** SQUARE + q ** SQUARE) ** (1 / SQUARE)
  if (reach < 1e-4) return -Math.min(wide, tall)
  return Math.hypot(x, y - middle) * (1 - 1 / reach)
}

type Spot = [x: number, other: number]

function cut(body: THREE.Object3D, axis: 'y' | 'z', at: number, from = -Infinity, to = Infinity) {
  body.updateMatrixWorld(true)
  const back = body.matrixWorld.clone().invert()
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
  const other = axis === 'y' ? 'z' : 'y'
  const spots: Spot[] = []
  body.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !node.castShadow) return
    const position = node.geometry.getAttribute('position')
    const { index } = node.geometry
    const into = back.clone().multiply(node.matrixWorld)
    const [p, q, r, s] = [0, 4, 8, 12].map((column) => into.elements[column + (axis === 'y' ? 1 : 2)])
    const under = new Uint8Array(position.count)
    for (let i = 0; i < position.count; i++) under[i] = Number(p * position.getX(i) + q * position.getY(i) + r * position.getZ(i) + s < at)
    const corners = [0, 0, 0]
    for (let i = 0; i < (index ?? position).count; i += 3) {
      for (let k = 0; k < 3; k++) corners[k] = index ? index.getX(i + k) : i + k
      if (under[corners[0]] === under[corners[1]] && under[corners[1]] === under[corners[2]]) continue
      for (let k = 0; k < 3; k++) {
        if (under[corners[k]] === under[corners[(k + 1) % 3]]) continue
        a.fromBufferAttribute(position, corners[k]).applyMatrix4(into)
        b.fromBufferAttribute(position, corners[(k + 1) % 3]).applyMatrix4(into)
        a.lerp(b, (at - a[axis]) / (b[axis] - a[axis]))
        if (a[other] >= from && a[other] <= to) spots.push([a.x, a[other]])
      }
    }
  })
  return spots
}

function solidOf(body: THREE.Object3D, middle: THREE.Vector3, reach?: number) {
  const work = solidifying(shell(body), middle, reach)
  let solid: Solid | null = null
  const step = () => {
    const { done, value } = work.next()
    if (done && value) solid = value
    return !solid
  }
  const whole = () => {
    while (!solid) step()
    return solid
  }
  steps.set(whole, step)
  return whole
}

const steps = new WeakMap<() => Solid, () => boolean>()
const SLICE = 4

export async function shaped(holds: (Hold | undefined)[], pause: () => Promise<void>) {
  for (const hold of holds) {
    const step = hold?.solid && steps.get(hold.solid)
    for (let since = performance.now(); step?.(); ) {
      if (performance.now() - since < SLICE) continue
      await pause()
      since = performance.now()
    }
    await pause()
  }
}

const span = (spots: Spot[]) => ({ low: Math.min(...spots.map(([, other]) => other)), high: Math.max(...spots.map(([, other]) => other)), wide: Math.max(...spots.map(([x]) => Math.abs(x))) })
const aim = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize()

export function cradle(body: THREE.Object3D, z: number): Hold {
  const slice = (off: number) => {
    const spots = cut(body, 'z', z + off)
    if (!spots.length) return null
    const { low, high } = span(spots)
    return { low, high: Math.min(high, low + 0.062), wide: span(spots.filter(([, y]) => y < low + 0.045)).wide }
  }
  const { low, high, wide: here } = slice(0) ?? { low: 0, high: 0.05, wide: 0.02 }
  const around = [-0.03, 0, 0.025, 0.045].map((off) => slice(off)).filter((it) => it !== null)
  const wide = Math.min(here + 0.006, Math.max(0, ...around.map((it) => it.wide)))
  const under = Math.max(low - 0.008, Math.min(low, ...around.map((it) => it.low)))
  const section = { y: (low + high) / 2, wide, tall: (high - low) / 2 }
  return {
    frame: new THREE.Matrix4(), section, slides: true, solid: solidOf(body, new THREE.Vector3(0, (low + high) / 2, z + 0.02)),
    palm: new THREE.Vector3(0.007 - 0.7 * wide, under - THICK + 0.002, z),
    along: aim(-0.79, 0.14, 0.6), across: aim(0.6, -0.1, 0.79),
    thumb: new THREE.Vector3(wide + PAD + 0.002, section.y + 0.008, 0.05),
  }
}

function post(top: THREE.Vector3, bottom: THREE.Vector3) {
  const down = bottom.clone().sub(top).normalize()
  const front = new THREE.Vector3(0, down.z, -down.y)
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), front, down).setPosition(top.clone().lerp(bottom, 0.5))
}

export function handle(body: THREE.Object3D, side: 'L' | 'R', y: number, z: number, trigger?: THREE.Vector3, drop = 0): Hold {
  const out = side === 'L' ? 1 : -1
  const solid = solidOf(body, new THREE.Vector3(0, y + 0.01, z + 0.025))
  const [upper, lower] = [y + 0.014, y - 0.016].map((height) => cut(body, 'y', height, z - 0.036, z + 0.036))
  if (upper.length && lower.length && Math.min(span(upper).wide, span(lower).wide) > SLIM) {
    const [a, b] = [span(upper), span(lower)]
    const frame = post(new THREE.Vector3(0, y + 0.014, (a.low + a.high) / 2), new THREE.Vector3(0, y - 0.016, (b.low + b.high) / 2))
    const section = { y: 0, wide: (a.wide + b.wide) / 2, tall: (a.high - a.low + b.high - b.low) / 4 }
    if (side === 'L') {
      const palm = new THREE.Vector3().setFromMatrixPosition(frame).addScaledVector(ROUND, section.wide + THICK).add(new THREE.Vector3(0.008, 0.009, -0.007))
      return { frame, section, solid, palm, along: aim(-0.69, 0.42, 0.58), across: aim(0.32, 0.91, -0.27), thumb: new THREE.Vector3(-section.wide - PAD - 0.002, 0.012, -0.012) }
    }
    const palm = new THREE.Vector3().setFromMatrixPosition(frame).add(new THREE.Vector3(out * (section.wide + THICK - 0.003), 0.009 - drop, -0.018))
    return { frame, section, solid, palm, along: aim(out * 0.2, -0.16, 0.97), across: aim(0, 1, 0.16), thumb: new THREE.Vector3(-out * (section.wide + PAD + 0.002), 0.012 - drop, -0.012), trigger }
  }
  const ahead = Math.max(0, Math.min(0.03, ((trigger?.z ?? 0.026) - 0.026) * 0.4))
  const [near, far] = [-0.045, -0.1].map((at) => {
    const whole = span(cut(body, 'z', at + ahead))
    const stock = span(cut(body, 'z', at + ahead).filter(([x]) => Math.abs(x) > whole.wide * 0.6))
    return whole.low < stock.low - 0.012 ? { ...whole, low: stock.low - 0.005 } : whole
  })
  const middle = (at: typeof near) => at.low + Math.min(0.022, (at.high - at.low) / 2)
  const frame = post(new THREE.Vector3(0, middle(near), ahead - 0.045), new THREE.Vector3(0, middle(far), ahead - 0.1))
  const wide = Math.min(near.wide, 0.018)
  return {
    frame, section: { y: 0, wide, tall: 0.022 }, solid,
    palm: new THREE.Vector3(out * (wide + THICK - 0.001), middle(near) - 0.025, ahead - 0.058),
    along: aim(out * 0.25, -0.25, 0.97), across: aim(0, 0.97, 0.25),
    thumb: new THREE.Vector3(out * (wide + PAD), -0.01, -0.055), trigger,
  }
}

export interface Clasp {
  side: 'L' | 'R'
  hold: Hold
  off: THREE.Vector3
  grip?: Grip
}

export function beside(mag: THREE.Object3D, at: THREE.Vector3, high = at.y + 0.02, low = at.y - 0.02, middle = 0, most = 0.022): Hold | null {
  const [upper, lower] = [high, low].map((height) => cut(mag, 'y', height))
  if (!upper.length || !lower.length) return null
  const [a, b] = [span(upper), span(lower)]
  const wide = Math.max(...[...upper, ...lower].map(([x]) => Math.abs(x - middle)))
  if (wide > most) return null
  const frame = post(new THREE.Vector3(middle, high, (a.low + a.high) / 2), new THREE.Vector3(middle, low, (b.low + b.high) / 2))
  const section = { y: 0, wide, tall: (a.high - a.low + b.high - b.low) / 4 }
  return { frame, section, solid: solidOf(mag, new THREE.Vector3(middle, (high + low) / 2, (a.low + a.high) / 2)), palm: at, along: aim(0, 0, 1), across: aim(0, 1, 0), thumb: new THREE.Vector3(wide + PAD + 0.002, 0.01, -0.03) }
}

export function midst(mag: THREE.Object3D, height: number) {
  const spots = cut(mag, 'y', height)
  const [left, right] = [Math.max(...spots.map(([x]) => x)), Math.min(...spots.map(([x]) => x))]
  const { low, high } = span(spots)
  return { x: (left + right) / 2, z: (low + high) / 2, wide: (left - right) / 2 }
}

export function claw(item: THREE.Object3D | THREE.Box3, side: 'L' | 'R' = 'R', from: 'above' | 'below' = 'above', z?: number, away = 0.02, shape = item instanceof THREE.Box3 ? null : item): Hold {
  const box = item instanceof THREE.Box3 ? item : new THREE.Box3().setFromObject(item)
  const [middle, size] = [box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3())]
  const block = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z).translate(middle.x, middle.y, middle.z))
  block.castShadow = true
  if (z !== undefined) middle.z = z
  const section = { y: 0, wide: size.x / 2, tall: size.y / 2 }
  const reach = Math.max(0.115, size.y / 2 + 0.06)
  const [out, up] = [side === 'L' ? 1 : -1, from === 'above' ? 1 : -1]
  return {
    frame: new THREE.Matrix4().setPosition(middle), section, solid: solidOf(shape && shell(shape).length ? shape : block, middle, reach),
    palm: middle.clone().add(new THREE.Vector3(out * 0.022, up * (section.tall + away), -0.004)),
    along: aim(-out * 0.8, -up * 0.3, 0.4), across: aim(out * 0.4, 0, -up * 0.9),
    thumb: new THREE.Vector3(out * (section.wide + PAD + 0.002), 0, up * 0.012),
  }
}

export function tray(item: THREE.Box3, shape: THREE.Object3D): Hold {
  const held = claw(item, 'L', 'below', undefined, 0.02, shape)
  const { palm, section, thumb } = held
  return { ...held, palm: palm.setX(-0.012), along: aim(0.96, 0.2, 0.1), across: aim(0.1, 0, -1), thumb: thumb.setX(-section.wide - PAD - 0.002) }
}

export function support(under: Hold): Hold {
  const { frame, section, palm, solid } = under
  const [wide, tall] = [section.wide + 0.013, section.tall + 0.014]
  return {
    frame, section: { y: 0, wide, tall }, solid, over: under,
    palm: palm.clone().setX(wide + THICK - 0.005).add(new THREE.Vector3(0, -0.022, 0.016)),
    along: aim(-0.3, -0.28, 0.92), across: aim(0, 0.95, 0.29),
    thumb: new THREE.Vector3(wide + 0.004, 0.05, -0.022),
  }
}

type Thumb = [bend: number, spread: number, fold: number]

const LAID = new THREE.Vector3(0, 0.02, 0.028)
const lain = new WeakMap<object, object>()
const found = new WeakMap<object, Thumb>()
const tried = new WeakMap<object, number>()
const ENOUGH = 20

function solve(key: object, cost: (at: Thumb) => number, settled: boolean) {
  const known = found.has(key)
  const times = settled ? (tried.get(key) ?? 0) + 1 : 0
  if (settled) tried.set(key, times)
  let best = found.get(key)
  if (!best) {
    let least = Infinity
    for (let bend = -1.5; bend <= 1.5; bend += 0.15) for (let spread = -1.5; spread <= 1.5; spread += 0.15) for (const fold of [0, 0.25, 0.5, 0.9]) {
      const value = cost([bend, spread, fold])
      if (value < least) [least, best] = [value, [bend, spread, fold]]
    }
  }
  for (const size of settled && known && times < ENOUGH ? [0.06, 0.02] : known ? [] : [0.08, 0.04, 0.02, 0.01]) for (const axis of [0, 1, 2]) for (const way of [-size, size]) {
    const next = [...best!] as Thumb
    next[axis] = axis === 2 ? Math.max(0, next[2] + way) : next[axis] + way
    if (cost(next) < cost(best!)) best = next
  }
  found.set(key, best!)
  return best!
}

interface Link {
  bone: THREE.Object3D
  rest: THREE.Quaternion
}

const [turn, spot, tip] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()]
const frames = [0, 1, 2, 3].map(() => new THREE.Matrix4())
const own = new THREE.Matrix4()

function place(link: Link, bend: number, spread: number, parent: THREE.Matrix4, into: THREE.Matrix4) {
  turn.setFromAxisAngle(BEND, bend)
  link.bone.quaternion.copy(link.rest).multiply(turn)
  if (spread) link.bone.quaternion.multiply(turn.setFromAxisAngle(SPREAD, spread))
  own.compose(link.bone.position, link.bone.quaternion, link.bone.scale)
  into.multiplyMatrices(parent, own)
}

type Bead = [x: number, y: number, z: number, thick: number]

const beads = new WeakMap<Hold, Bead[]>()

function between(at: THREE.Vector3, list: Bead[] | undefined) {
  if (!list) return Infinity
  let least = Infinity
  for (let i = 0; i < list.length; i++) {
    const bead = list[i]
    const far = Math.sqrt((at.x - bead[0]) ** 2 + (at.y - bead[1]) ** 2 + (at.z - bead[2]) ** 2) - bead[3]
    if (far < least) least = far
  }
  return least
}

const SPOTS = [[1.5, 2.0, 0.2, 0.4], [3.4, 2.78, -2.6, 0.7], [3.4, 2.6, 2.8, 0.7], [3.6, 1.78, 0.2, 0.15], [5.4, 1.8, -2.4, 0.5], [5.6, 1.78, 0.4, 0.4], [5.6, 2.46, 3, 0.8], [7.4, 1.4, -2.4, 0.8], [7.4, 1.8, 0, 0.8], [7.4, 2.08, 2.4, 0.8], [7, 2.16, 4, 0.6], [9.6, 1.22, -2.2, 0.7], [9.8, 1.42, 0.1, 0.7], [9.4, 1.88, 2.3, 0.7], [6.4, 0.9, -3.4, 0.9]] as const
const CORE = [[2, 0.4, 0], [4.5, 0.3, -1.6], [4.5, 0.4, 1.6], [7, 0.3, -1.6], [7, 0.4, 1], [6.6, 1, 3], [2.7, 0.6, -3]] as const
const CROSS = [[3.2, 1.7, -3.4], [4, 2.5, -3.6]] as const
const LOWER = [[8.9, 0.5, 2.1], [8.02, 1.2, 3.97], [10.4, 1.5, 2.1], [9.4, 2, 3.97]] as const
const STARTS = [[0, 0, 0], [0, 0, 0.014], [0, -0.01, 0.014], [0.006, -0.01, 0], [0.006, 0, 0.02]]
const THROUGH = 0.012
const ROOTS = [[9.44, -0.2, -2.24], [9.56, -0.19, 0.15], [8.02, 1.2, 3.97]] as const
const HEEL = 0.08
const KNUCKLE = 0.013

function basis(x: THREE.Vector3, y: THREE.Vector3) {
  const across = x.clone().cross(y).normalize()
  return new THREE.Matrix4().makeBasis(x, across.clone().cross(x), across)
}

type Fit = Pick<Hold, 'palm' | 'along' | 'across'> & { hand: THREE.Matrix4 }

const INDEX = [0.03, -0.022, -0.055]
const [NEAR, PULL, FLAT, LEVEL] = [0.004, 5, 0.38, 0.4]
const fits = new WeakMap<Hold, Fit>()

const seeking = new WeakMap<Hold, Generator<undefined, Fit, undefined>>()

export function seated(held: Hold, side: 'L' | 'R', slice = Infinity) {
  const known = fits.get(held)
  if (known) return known
  if (!held.solid || (held.over && !beads.has(held.over))) return held
  const work = seeking.get(held) ?? seating(held, held.solid(), side)
  seeking.set(held, work)
  for (const since = performance.now(); ; ) {
    const { done, value } = work.next()
    if (done) return value
    if (performance.now() - since >= slice) return held
  }
}

function* seating(held: Hold, solid: Solid, side: 'L' | 'R'): Generator<undefined, Fit, undefined> {
  const under = held.over && beads.get(held.over)
  const flip = side === 'L' ? 1 : -1
  const [first, middle, last] = ROOTS.map(([x, y, z]) => new THREE.Vector3(x, y, z * flip))
  const back = basis(middle.clone().normalize(), first.clone().sub(last).normalize()).invert()
  const spots = SPOTS.map(([x, y, z, weight]) => ({ at: new THREE.Vector3(x, y, z * flip).multiplyScalar(0.01), weight }))
  const core = [...CORE, ...(held.over ? LOWER : [])].map(([x, y, z]) => new THREE.Vector3(x, y, z * flip).multiplyScalar(0.01))
  const cross = held.trigger && held.thumb.x * flip < 0 ? CROSS.map(([x, y, z]) => new THREE.Vector3(x, y, z * flip).multiplyScalar(0.01)) : []
  const reach = held.trigger && held.thumb.x * flip > 0 ? held.trigger.clone().add(new THREE.Vector3(INDEX[0] * flip, INDEX[1], INDEX[2])) : null
  const start = basis(held.along.clone(), held.across.clone().addScaledVector(held.along, -held.across.dot(held.along)).normalize())
  const [spin, tilt] = [new THREE.Matrix4(), new THREE.Euler()]
  const at = new THREE.Vector3()
  const posed = ([x, y, z, a, b, c]: number[]) => {
    const frame = start.clone().multiply(spin.makeRotationFromEuler(tilt.set(a, b, c)))
    const along = new THREE.Vector3().setFromMatrixColumn(frame, 0)
    return { along, across: new THREE.Vector3().setFromMatrixColumn(frame, 1), palm: held.palm.clone().add(at.set(x, y, z)), hand: frame.clone().multiply(back) }
  }
  const cost = (by: number[]) => {
    const { along, palm, hand } = posed(by)
    const wrist = palm.addScaledVector(along, -HEEL)
    let sum = 0
    for (const { at: spot, weight } of spots) {
      at.copy(spot).applyMatrix4(hand).add(wrist)
      const gap = Math.min(depth(solid, at.x, at.y, at.z), between(at, under)) + PRESS
      sum += weight * (gap < 0 ? -gap * 7 : Math.min(gap, 0.05))
    }
    const [x, y, z, a, b, c] = by
    for (const spot of core) {
      at.copy(spot).applyMatrix4(hand).add(wrist)
      sum += Math.max(0, THROUGH - Math.min(depth(solid, at.x, at.y, at.z), between(at, under))) * 7
    }
    for (const spot of cross) {
      at.copy(spot).applyMatrix4(hand).add(wrist)
      sum += Math.max(0, PAD - depth(solid, at.x, at.y, at.z)) * 7
    }
    if (reach) sum += Math.max(0, -along.y - FLAT) * LEVEL
    if (reach) sum += Math.max(0, at.copy(first).multiplyScalar(0.01).applyMatrix4(hand).add(wrist).distanceTo(reach) - NEAR) * PULL
    const up = x * held.across.x + y * held.across.y + z * held.across.z
    return sum + Math.hypot(x, y, z) * 0.25 + Math.abs(up) * 1.6 + (a * a + b * b + c * c) * (held.over ? 0.16 : 0.06)
  }
  let best = [0, 0, 0, 0, 0, 0]
  let least = cost(best)
  const starts = held.over ? STARTS : (cross.length ? [0, -0.014, -0.028] : [0]).map((drop) => held.across.toArray().map((value) => value * drop))
  for (const start of starts) {
    let here = [...start, 0, 0, 0]
    let low = cost(here)
    for (let size = 1; size > 0.05; size *= 0.6) for (let round = 0; round < 3; round++) {
      yield
      for (let axis = 0; axis < 6; axis++) for (const way of [-1, 1]) {
        const next = [...here]
        next[axis] += way * size * (axis < 3 ? 0.012 : 0.16)
        if (axis > 2 && Math.abs(next[axis]) > 0.4) continue
        const value = cost(next)
        if (value < low) [low, here] = [value, next]
      }
    }
    if (low < least) [least, best] = [low, here]
  }
  const { palm, along, across, hand } = posed(best)
  const fit = { palm, along, across, hand: hand.setPosition(palm.clone().addScaledVector(along, -HEEL)) }
  fits.set(held, fit)
  return fit
}

const LEAST = [-0.35, 0, -0.1]
const DRAWN = [0.35, 0.8, 1.3]
const PIERCED = 7
const laid = new WeakMap<object, Map<number, Thumb>>()
const [STILL, CALM, NEARBY, STRAINED] = [0.0004, 5, 0.01, 0.014]
const PROBES = [[0, 0, 0], [0.1, 0, 0], [0, 0, 0.05]].map((at) => new THREE.Vector3(...at))
const watched = new WeakMap<object, { last: THREE.Matrix4; calm: number; strained: boolean }>()
const bent = new WeakMap<object, object>()

function strained(key: object, live: THREE.Matrix4, fitted: THREE.Matrix4, unit: number) {
  const seen = watched.get(key) ?? { last: live.clone(), calm: 0, strained: false }
  watched.set(key, seen)
  const apart = (to: THREE.Matrix4) => Math.max(...PROBES.map((probe) => tip.copy(probe).multiplyScalar(unit).applyMatrix4(live).distanceTo(spot.copy(probe).multiplyScalar(unit).applyMatrix4(to))))
  seen.calm = apart(seen.last) < STILL ? seen.calm + 1 : 0
  seen.last.copy(live)
  const off = apart(fitted)
  if (off < NEARBY) seen.strained = false
  else if (off > STRAINED && seen.calm >= CALM) seen.strained = true
  return seen.strained
}

function other(key: object) {
  if (!bent.has(key)) bent.set(key, {})
  return bent.get(key)!
}

const even = (value: number, grain: number) => Math.round(value / grain) * grain

const sized = (hand: THREE.Object3D) => {
  const { x, y, z } = hand.getWorldScale(new THREE.Vector3())
  return new THREE.Vector3(...[x, y, z].map((value) => even(value, 1e-4)))
}

export function wrap(hand: THREE.Object3D, fingers: Link[][], thumb: Link[], body: { matrixWorld: THREE.Matrix4 }, held: Hold, whole: boolean, squeeze = 1) {
  const { frame: turned, section, thumb: rest, trigger } = held
  const solid = held.solid?.()
  const under = held.over && beads.get(held.over)
  const fit = fits.get(held)
  const early = Boolean(held.over && !fit)
  const size = sized(hand)
  const unit = 1 / size.x
  const live = frames[0].multiplyMatrices(body.matrixWorld, turned).invert().multiply(hand.matrixWorld).clone()
  const fitted = fit && turned.clone().invert().multiply(fit.hand).scale(size)
  const strain = Boolean(fitted && strained(rest, live, fitted, unit))
  const settled = whole && (!fitted || strain)
  const start = fitted && !strain ? fitted : live
  const [key, pulling] = [early ? turned : rest, trigger].map((it) => (strain && it ? other(it) : it)) as [object, object]
  const rested = (tried.get(key) ?? 0) >= ENOUGH
  const gap = (frame: THREE.Matrix4, long: number, thick = PAD) => {
    let least = Infinity
    if (!solid) {
      for (const share of [0.45, 0.75, 1]) {
        tip.set(long * share, 0, 0).applyMatrix4(frame)
        least = Math.min(least, apart(tip.x, tip.y, section))
      }
      return least - PAD
    }
    for (const share of SHARES) {
      tip.set(long * share, 0, 0).applyMatrix4(frame).applyMatrix4(turned)
      least = Math.min(least, depth(solid, tip.x, tip.y, tip.z), under ? between(tip, under) : Infinity)
    }
    return least - thick + PRESS
  }
  const end = (digit: number) => (solid ? ENDS[digit] : TIP[digit ? 0 : 1]) * unit
  const close = (chain: Link[]) => {
    let parent = start
    chain.forEach((link, joint) => {
      const next = chain[joint + 1]
      const long = next ? next.bone.position.x : end(1)
      const into = frames[joint + 1]
      let bend = joint ? 0.05 : -0.5
      const step = (MOST[joint] - bend) / STEPS
      place(link, bend, 0, parent, into)
      for (let i = 0; i < STEPS && gap(into, long) > 0; i++) place(link, (bend += step), 0, parent, into)
      if (gap(into, long) < -0.001) place(link, bend - step / 2, 0, parent, into)
      parent = into
    })
  }
  const lay = (chain: Link[], digit: number) => {
    const reach = [chain[1].bone.position.x, chain[2].bone.position.x, end(digit)]
    const joint = (k: number, bend: number) => {
      place(chain[k], bend, 0, k ? frames[k] : start, frames[k + 1])
      const far = gap(frames[k + 1], reach[k], FLESH[digit][k])
      return far < 0 ? -far * PIERCED : Math.min(far, 0.03) * DRAWN[k]
    }
    const cost = (at: Thumb) => {
      let sum = 0
      for (let k = 0; k < 3; k++) sum += joint(k, at[k]) + Math.max(0, LEAST[k] - at[k], at[k] - MOST[k]) * 0.2
      return sum + Math.abs(at[2] - at[1] * 0.6) * 0.0035 + Math.abs(at[1] - 0.75) * 0.0012 + Math.max(0, 0.6 - at[1]) * 0.03 + Math.max(0, 0.15 - at[0]) * 0.004
    }
    const cached = laid.get(key) ?? new Map<number, Thumb>()
    laid.set(key, cached)
    let best = cached.get(digit)
    if (!best) {
      let least = Infinity
      for (let a = -0.3; a <= 1.4; a += 0.17) {
        const one = joint(0, a)
        if (one >= least) continue
        for (let b = 0; b <= 1.7; b += 0.17) for (const c of [0, 0.25, 0.5, 0.8, 1.1]) {
          joint(0, a)
          const value = cost([a, b, c])
          if (value < least) [least, best] = [value, [a, b, c]]
        }
      }
    }
    if ((settled && !rested) || !cached.has(digit)) for (const size of cached.has(digit) ? [0.04, 0.012] : [0.08, 0.05, 0.03, 0.02, 0.01]) for (const axis of [0, 1, 2]) for (const way of [-size, size]) {
      const next = [...best!] as Thumb
      next[axis] += way
      if (cost(next) < cost(best!) - 1e-6) best = next
    }
    cached.set(digit, best!)
    cost(best!)
  }
  fingers.forEach((chain, i) => {
    if (trigger && !i) return
    if (solid) lay(chain, i + 1)
    else close(chain)
  })
  const side = Math.sign(fingers[3][0].bone.position.z - fingers[0][0].bone.position.z)
  const [base, middle, last] = thumb
  const pose = ([bend, spread, fold]: Thumb) => {
    place(base, bend, spread, start, frames[1])
    place(middle, fold * 0.6, 0, frames[1], frames[2])
    place(last, fold, 0, frames[2], frames[3])
  }
  const lifted = () => {
    const [near, far] = [1, -1].map((way) => {
      tip.set(end(0) * 0.7, way * 0.011 * unit, 0).applyMatrix4(frames[3]).applyMatrix4(turned)
      return Math.min(depth(solid!, tip.x, tip.y, tip.z), between(tip, under))
    })
    tip.set(end(0), 0, 0).applyMatrix4(frames[3]).applyMatrix4(turned)
    const loose = Math.min(depth(solid!, tip.x, tip.y, tip.z), between(tip, under)) - FLESH[0][2]
    return Math.max(0, near - far + 0.012) * 0.2 + Math.max(0, loose) * 1.6 + Math.max(0, section.wide + 0.004 - Math.sign(rest.x) * tip.x) * 4
  }
  const cost = (at: Thumb) => {
    pose(at)
    const gaps = [gap(frames[1], middle.bone.position.x, FLESH[0][0]), gap(frames[2], last.bone.position.x, FLESH[0][1]), gap(frames[3], end(0), FLESH[0][2])]
    const inside = gaps.reduce((sum, value) => sum + Math.max(0, (solid ? 0 : 0.001) - value), 0)
    const loose = solid ? Math.max(0, gaps[2]) * 2.2 + Math.max(0, gaps[1]) * 0.7 : gaps.reduce((sum, value) => sum + Math.max(0, value - 0.002), 0) * 0.3
    spot.setFromMatrixPosition(frames[1])
    tip.set(TIP[1] * unit, 0, 0).applyMatrix4(frames[3])
    const off = Math.hypot(tip.x - rest.x, tip.y - rest.y, (tip.z - spot.z - rest.z) * 0.7)
    const bending = solid ? (Math.max(0, Math.abs(at[0]) - 0.5) + Math.max(0, Math.abs(at[1]) - 0.45)) * 0.05 + Math.max(0, at[2] - 0.35) * 0.03 + lifted() : 0
    return inside * 9 + off * (solid ? 0.55 : 1) + loose + bending + at[2] * 0.006
  }
  pose(solve(key, cost, settled))
  if (trigger) {
    const goal = trigger.clone().applyMatrix4(turned.clone().invert())
    const point = ([bend, spread, fold]: Thumb) => {
      const [knuckle, second, third] = fingers[0]
      place(knuckle, bend, spread * 0.4, start, frames[1])
      place(second, fold, 0, frames[1], frames[2])
      place(third, fold * 0.7, 0, frames[2], frames[3])
    }
    const chain = fingers[0]
    const clash = () => (solid ? [1, 2, 3].reduce((sum, i) => sum + Math.max(0, -gap(frames[i], i < 3 ? chain[i].bone.position.x : end(1) * 0.8, FLESH[1][i - 1] * 0.85)), 0) : 0)
    const miss = (at: Thumb) => {
      point(at)
      const wide = [2, 3].reduce((sum, i) => sum + Math.max(0, 0.015 - 0.004 * (i - 2) - side * spot.setFromMatrixPosition(frames[i]).x), 0)
      const inside = clash()
      tip.set(TIP[0] * 0.7 * unit, 0, 0).applyMatrix4(frames[3])
      return tip.distanceTo(goal) + wide * 3 + inside * 4 + Math.abs(at[1]) * 0.002
    }
    const pulled = solve(pulling, miss, settled)
    if (solid && squeeze < 1) {
      if (!lain.has(pulling)) lain.set(pulling, {})
      const beside = trigger.clone().add(LAID)
      const lie = (at: Thumb) => {
        point(at)
        const inside = [1, 2, 3].reduce((sum, i) => sum + Math.max(0, -gap(frames[i], i < 3 ? chain[i].bone.position.x : end(1), FLESH[1][i - 1])), 0)
        const loose = Math.max(0, gap(frames[3], end(1), FLESH[1][2]))
        tip.set(TIP[0] * unit, 0, 0).applyMatrix4(frames[3]).applyMatrix4(turned)
        return inside * 5 + loose * 1.2 + Math.hypot(tip.y - beside.y, tip.z - beside.z) * 0.6 + Math.max(0, side * -tip.x) + Math.abs(at[1]) * 0.002 + Math.max(0, at[2] - 0.35) * 0.02
      }
      const flat = solve(lain.get(pulling)!, lie, settled)
      point(pulled.map((value, i) => flat[i] + (value - flat[i]) * squeeze) as Thumb)
    } else point(pulled)
  }
  hand.updateWorldMatrix(false, true)
  if (solid && trigger && whole && fit && !strain && !beads.has(held)) {
    const back = fit.hand.clone().scale(size).multiply(hand.matrixWorld.clone().invert())
    const list: Bead[] = []
    ;[thumb, ...fingers.slice(1)].forEach((chain, i) => chain.forEach(({ bone }, joint) => {
      const digit = i ? i + 1 : 0
      const long = chain[joint + 1]?.bone.position.x ?? end(digit)
      for (const share of [0, 0.25, 0.5, 0.75, 1]) {
        spot.set(long * share, 0, 0).applyMatrix4(bone.matrixWorld).applyMatrix4(back)
        list.push([...spot.toArray().map((value) => even(value, 2e-4)) as [number, number, number], FLESH[digit][joint]])
      }
    }))
    for (const [x, y, z] of ROOTS) for (const share of [0.1, 0.4, 0.7, 1]) {
      spot.set(x * share, y * share + 0.4, z * side * (0.5 + share * 0.5)).applyMatrix4(hand.matrixWorld).applyMatrix4(back)
      list.push([...spot.toArray().map((value) => even(value, 2e-4)) as [number, number, number], KNUCKLE])
    }
    beads.set(held, list)
  }
}
