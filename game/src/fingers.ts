import * as THREE from 'three'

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
}

const SQUARE = 4
const THICK = 0.017
const PAD = 0.009
const STEPS = 22
const MOST = [1.35, 1.75, 1.15]
const TIP = [0.022, 0.026]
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
  const wide = Math.min(here + 0.006, Math.max(...[-0.03, 0, 0.025, 0.045].map((off) => slice(off)?.wide ?? 0)))
  const section = { y: (low + high) / 2, wide, tall: (high - low) / 2 }
  return {
    frame: new THREE.Matrix4(), section, slides: true,
    palm: new THREE.Vector3(0.007 - 0.7 * wide, low - THICK + 0.002, z),
    along: aim(-0.79, 0.14, 0.6), across: aim(0.6, -0.1, 0.79),
    thumb: new THREE.Vector3(wide + PAD + 0.002, section.y + 0.008, 0.05),
  }
}

function post(top: THREE.Vector3, bottom: THREE.Vector3) {
  const down = bottom.clone().sub(top).normalize()
  const front = new THREE.Vector3(0, down.z, -down.y)
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), front, down).setPosition(top.clone().lerp(bottom, 0.5))
}

export function handle(body: THREE.Object3D, side: 'L' | 'R', y: number, z: number, trigger?: THREE.Vector3): Hold {
  const out = side === 'L' ? 1 : -1
  const [upper, lower] = [y + 0.014, y - 0.016].map((height) => cut(body, 'y', height, z - 0.036, z + 0.036))
  if (upper.length && lower.length) {
    const [a, b] = [span(upper), span(lower)]
    const frame = post(new THREE.Vector3(0, y + 0.014, (a.low + a.high) / 2), new THREE.Vector3(0, y - 0.016, (b.low + b.high) / 2))
    const section = { y: 0, wide: (a.wide + b.wide) / 2, tall: (a.high - a.low + b.high - b.low) / 4 }
    const palm = new THREE.Vector3().setFromMatrixPosition(frame).add(new THREE.Vector3(out * (section.wide + THICK - 0.003), 0, -0.018))
    return { frame, section, palm, along: aim(out * 0.2, -0.16, 0.97), across: aim(0, 1, 0.16), thumb: new THREE.Vector3(-out * (section.wide + PAD + 0.002), 0.012, -0.012), trigger }
  }
  const [near, far] = [-0.045, -0.1].map((at) => span(cut(body, 'z', at)))
  const middle = (at: typeof near) => at.low + Math.min(0.022, (at.high - at.low) / 2)
  const frame = post(new THREE.Vector3(0, middle(near), -0.045), new THREE.Vector3(0, middle(far), -0.1))
  const wide = Math.min(near.wide, 0.018)
  return {
    frame, section: { y: 0, wide, tall: 0.022 },
    palm: new THREE.Vector3(out * (wide + THICK - 0.001), middle(near) - 0.01, -0.058),
    along: aim(out * 0.1, -0.5, 0.86), across: aim(0, 0.86, 0.5),
    thumb: new THREE.Vector3(-out * (wide + PAD + 0.002), -0.008, -0.012), trigger,
  }
}

export interface Clasp {
  side: 'L' | 'R'
  hold: Hold
  off: THREE.Vector3
}

export function beside(mag: THREE.Object3D, at: THREE.Vector3, high = at.y + 0.02, low = at.y - 0.02): Hold | null {
  const [upper, lower] = [high, low].map((height) => cut(mag, 'y', height))
  if (!upper.length || !lower.length) return null
  const [a, b] = [span(upper), span(lower)]
  const wide = Math.max(a.wide, b.wide)
  if (wide > 0.022) return null
  const frame = post(new THREE.Vector3(0, high, (a.low + a.high) / 2), new THREE.Vector3(0, low, (b.low + b.high) / 2))
  const section = { y: 0, wide, tall: (a.high - a.low + b.high - b.low) / 4 }
  return { frame, section, palm: at, along: aim(0, 0, 1), across: aim(0, 1, 0), thumb: new THREE.Vector3(wide + PAD + 0.002, 0.01, -0.03) }
}

export function claw(item: THREE.Object3D | THREE.Box3, side: 'L' | 'R' = 'R', from: 'above' | 'below' = 'above', z?: number, away = 0.02): Hold {
  const box = item instanceof THREE.Box3 ? item : new THREE.Box3().setFromObject(item)
  const [middle, size] = [box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3())]
  if (z !== undefined) middle.z = z
  const section = { y: 0, wide: size.x / 2, tall: size.y / 2 }
  const [out, up] = [side === 'L' ? 1 : -1, from === 'above' ? 1 : -1]
  return {
    frame: new THREE.Matrix4().setPosition(middle), section,
    palm: middle.clone().add(new THREE.Vector3(out * 0.022, up * (section.tall + away), -0.004)),
    along: aim(-out * 0.8, -up * 0.3, 0.4), across: aim(out * 0.4, 0, -up * 0.9),
    thumb: new THREE.Vector3(out * (section.wide + PAD + 0.002), 0, up * 0.012),
  }
}

export function support({ frame, section, palm }: Hold): Hold {
  const [wide, tall] = [section.wide + 0.013, section.tall + 0.014]
  return {
    frame, section: { y: 0, wide, tall },
    palm: palm.clone().setX(wide + THICK - 0.005).add(new THREE.Vector3(0, -0.009, 0.02)),
    along: aim(-0.3, -0.28, 0.92), across: aim(0, 0.95, 0.29),
    thumb: new THREE.Vector3(wide + 0.004, 0.05, -0.022),
  }
}

type Thumb = [bend: number, spread: number, fold: number]

const found = new WeakMap<object, Thumb>()

function solve(key: object, cost: (at: Thumb) => number, settled: boolean) {
  let best = found.get(key)
  if (!best) {
    let least = Infinity
    for (let bend = -1.5; bend <= 1.5; bend += 0.15) for (let spread = -1.5; spread <= 1.5; spread += 0.15) for (const fold of [0, 0.25, 0.5, 0.9]) {
      const value = cost([bend, spread, fold])
      if (value < least) [least, best] = [value, [bend, spread, fold]]
    }
  }
  if (settled) for (const size of [0.06, 0.02]) for (const axis of [0, 1, 2]) for (const way of [-size, size]) {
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

export function wrap(hand: THREE.Object3D, fingers: Link[][], thumb: Link[], body: { matrixWorld: THREE.Matrix4 }, { frame: turned, section, thumb: rest, trigger }: Hold, settled: boolean) {
  const start = frames[0].multiplyMatrices(body.matrixWorld, turned).invert().multiply(hand.matrixWorld).clone()
  const unit = 1 / hand.getWorldScale(spot).x
  const gap = (frame: THREE.Matrix4, long: number) => {
    let least = Infinity
    for (const share of [0.45, 0.75, 1]) {
      tip.set(long * share, 0, 0).applyMatrix4(frame)
      least = Math.min(least, apart(tip.x, tip.y, section))
    }
    return least
  }
  for (const chain of trigger ? fingers.slice(1) : fingers) {
    let parent = start
    chain.forEach((link, joint) => {
      const next = chain[joint + 1]
      const long = next ? next.bone.position.x : TIP[0] * unit
      const into = frames[joint + 1]
      let bend = joint ? 0.05 : -0.5
      const step = (MOST[joint] - bend) / STEPS
      place(link, bend, 0, parent, into)
      for (let i = 0; i < STEPS && gap(into, long) > PAD; i++) place(link, (bend += step), 0, parent, into)
      if (gap(into, long) < PAD - 0.001) place(link, bend - step / 2, 0, parent, into)
      parent = into
    })
  }
  const [base, middle, end] = thumb
  const pose = ([bend, spread, fold]: Thumb) => {
    place(base, bend, spread, start, frames[1])
    place(middle, fold * 0.6, 0, frames[1], frames[2])
    place(end, fold, 0, frames[2], frames[3])
  }
  const cost = (at: Thumb) => {
    pose(at)
    const gaps = [gap(frames[1], middle.bone.position.x), gap(frames[2], end.bone.position.x), gap(frames[3], TIP[1] * unit)]
    const inside = gaps.reduce((sum, value) => sum + Math.max(0, PAD + 0.001 - value), 0)
    const loose = gaps.reduce((sum, value) => sum + Math.max(0, value - PAD - 0.002), 0)
    spot.setFromMatrixPosition(frames[1])
    tip.set(TIP[1] * unit, 0, 0).applyMatrix4(frames[3])
    const off = Math.hypot(tip.x - rest.x, tip.y - rest.y, (tip.z - spot.z - rest.z) * 0.7)
    return inside * 6 + off + loose * 0.3 + at[2] * 0.006
  }
  pose(solve(rest, cost, settled))
  if (trigger) {
    const goal = trigger.clone().applyMatrix4(turned.clone().invert())
    const point = ([bend, spread, fold]: Thumb) => {
      const [knuckle, second, last] = fingers[0]
      place(knuckle, bend, spread * 0.4, start, frames[1])
      place(second, fold, 0, frames[1], frames[2])
      place(last, fold * 0.7, 0, frames[2], frames[3])
    }
    const side = Math.sign(-rest.x)
    const miss = (at: Thumb) => {
      point(at)
      const wide = [2, 3].reduce((sum, i) => sum + Math.max(0, 0.015 - 0.004 * (i - 2) - side * spot.setFromMatrixPosition(frames[i]).x), 0)
      tip.set(TIP[0] * 0.7 * unit, 0, 0).applyMatrix4(frames[3])
      return tip.distanceTo(goal) + wide * 3 + Math.abs(at[1]) * 0.002
    }
    point(solve(trigger, miss, settled))
  }
  hand.updateWorldMatrix(false, true)
}
