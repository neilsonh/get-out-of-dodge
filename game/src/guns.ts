import * as THREE from 'three'
import { pause } from './breath'
import { beside, claw, cradle, handle, shaped, support, tray, type Clasp, type Hold } from './fingers'
import type { Build, Placed, Style, Swinging } from './arsenal/build'
import { casting, forged } from './arsenal/forge'
import { HANDGUNS } from './arsenal/handguns'
import { grenade, HEAVIES, rocket } from './arsenal/heavies'
import { RIFLES } from './arsenal/rifles'
import { BAKELITE as LEATHER, box, BRASS, DARK, dress, gilded, GREEN, HOLE, hoop, lathe, lenses, OLIVE, PARK, pin, plate, RED, rod, round, stamp, STEEL, strap, weld as fuse } from './arsenal/smith'
import { SMGS } from './arsenal/smgs'
import { isOdd, type Odd } from './oddments'
import { fused } from './batches'
import { finish } from './lazily'
import { send, shapes, ship } from './ship'
import { furnished, gripped, prop } from './mounts'
import { loosened, clasped, drawn, grip, riding, taken as held, type Grip } from './grips'
import { rigged, type Motion } from './rigs'
import { SHOTS, type Gun, type Thrown } from './goods'
import { gaited } from './feeding'
import { mannered } from './handling'
import type { Spot } from './reload'

export interface Pose {
  at: THREE.Vector3
  along: THREE.Vector3
  across: THREE.Vector3
  rides?: 'action' | 'lid'
  grip?: Grip
}

export type Poses = Partial<Record<Spot, Pose>>

export interface Model {
  holds: Record<'L' | 'R', Hold>
  clasp: Clasp | null
  body: THREE.Group
  fore: THREE.Vector3
  muzzle: THREE.Vector3
  port: THREE.Vector3
  long: boolean
  sight: number
  butt: number
  tilt: number
  eye: number
  upright: boolean
  style: Style
  action: THREE.Object3D | null
  bolt: THREE.Object3D | null
  drum: THREE.Object3D | null
  link?: THREE.Object3D | null
  trigger: THREE.Object3D | null
  hammer: THREE.Object3D | null
  mag: THREE.Object3D | null
  rounds?: THREE.Object3D
  lid: THREE.Object3D | null
  round: THREE.Object3D | null
  strip: THREE.Object3D | null
  poses: Poses
  stroke: number
  tips?: number
  rig?: (motion: Motion) => void
}

const BUILD: Record<Exclude<Gun, Odd>, () => Build> = { ...HANDGUNS, p38: HANDGUNS.m1911, luger: HANDGUNS.m1911, colt: HANDGUNS.python, ...SMGS, p90: SMGS.mp5, mac10: SMGS.uzi, sten: SMGS.mp40, ...RIFLES, m16: RIFLES.m4, famas: RIFLES.aug, fal: RIFLES.m4, dragunov: RIFLES.ak47, rpk: RIFLES.ak47, ...HEAVIES, spas12: HEAVIES.trench }
export const LIFT = 1.05
export const OPEN = 1.35

const weld = (parts: THREE.Mesh[]) => (parts[0]?.geometry.userData.forged ? new THREE.Group().add(...parts.map((part) => part.clone())) : fuse(parts))

const metres = ([x, y, z]: readonly [number, number, number]) => new THREE.Vector3(x, y, z).multiplyScalar(0.001)
const pose = ({ at, along, across, rides }: Placed): Pose => ({ at: metres(at), along: new THREE.Vector3(...along).normalize(), across: new THREE.Vector3(...across).normalize(), rides })

type Facing = Pick<Placed, 'along' | 'across'>
const BESIDE: Facing = { along: [-0.3, 0.2, 1], across: [0, 1, 0] }
const GRASPED: Facing = { along: [0.12, 0.12, 1], across: [0, 1, 0] }
const ABOVE: Facing = { along: [-1, -0.1, 0.25], across: [-0.2, 0, -1] }
const RISING: Facing = { along: [-0.4, 0.82, 0.4], across: [0, 0.44, -0.9] }
const BENEATH: Facing = { along: [-0.05, 0.86, 0.5], across: [0, 0.5, -0.86] }
const OVERHAND: Facing = { along: [-0.75, 0.5, 0.42], across: [-0.32, 0.21, -0.82] }
const RIGHT: Facing = { along: [0.35, -0.1, 1], across: [0, 1, 0] }

function posed({ low, pull, stroke = 0, poses = {}, lid, tilt }: Build, mag: THREE.Object3D | null, gun: Gun): Poses {
  const placed: Partial<Record<Spot, Placed>> = {}
  if (mag) {
    const box = new THREE.Box3().setFromObject(mag)
    const [middle, size] = [box.getCenter(new THREE.Vector3()).multiplyScalar(1000), box.getSize(new THREE.Vector3()).multiplyScalar(1000)]
    const [bottom, side] = [box.min.y * 1000, box.max.x * 1000]
    placed.mag = low ? { at: [side + 15, bottom - 30, box.min.z * 1000 + 24], ...GRASPED } : { at: [side + 17, bottom + size.y * 0.36, middle.z - 6], ...(size.x < 45 ? GRASPED : BESIDE) }
    const [x, y, z] = placed.mag.at
    placed.pulled = { ...placed.mag, at: [x + 15, y - (low ? 120 : Math.min(150, size.y * 0.95)), z + 20] }
  }
  if (pull) {
    const manner = mannered(gun)
    const [side, ...knob] = pull
    const [x, y, z] = !manner || side !== 'over' ? knob : manner.rises ? [knob[0] + 34, knob[1] - 21, knob[2] - 7] : [knob[0] + 14, knob[1] - 4, knob[2]]
    const facing = side === 'over' ? (!manner ? ABOVE : manner.rises ? RISING : OVERHAND) : side === 'L' ? (manner ? BENEATH : BESIDE) : RIGHT
    placed.pull = { at: [x, y, z], ...facing }
    placed.back = { at: [x, y, z - stroke], ...facing }
  }
  if (lid) {
    placed.lid = { at: [20, 116, -20], ...ABOVE, rides: 'lid' }
  }
  if (placed.mag) placed.tapped = { ...placed.mag, at: [placed.mag.at[0], placed.mag.at[1] - 45, placed.mag.at[2]] }
  const all = { ...placed, ...mannered(gun)?.spots, ...poses, ...gaited(gun)?.spots }
  if (tilt && tilt > 0 && all.mag && !gaited(gun)?.spots?.pulled) all.pulled = { ...all.mag, at: [all.mag.at[0] + 8, all.mag.at[1] - 24, all.mag.at[2] + 250] }
  return Object.fromEntries(Object.entries(all).map(([spot, value]) => [spot, pose(value)]))
}

const cartridge = (x: number, y: number, z: number, wide = 5.4, long = 46) => round(z - long, z + long * 0.08, z + long * 0.5, y, wide, x)
const shell = (x: number) => [rod(-26, 34, 0, 9.8, RED, x), rod(-30, -14, 0, 10.4, BRASS, x)]
const loader = () => [rod(-22, -8, 0, 10, DARK), rod(-8, -2, 0, 17, DARK), ...Array.from({ length: 6 }, (_, i) => cartridge(Math.sin(i * 1.0472) * 12.4, Math.cos(i * 1.0472) * 12.4, 24, 5, 26)).flat()]
const cupped = (hold: Hold): Hold => {
  const { section: { tall } } = hold
  const middle = new THREE.Vector3().setFromMatrixPosition(hold.frame)
  return { ...hold, palm: middle.add(new THREE.Vector3(0, -tall - 0.021, -0.016)), along: new THREE.Vector3(-0.25, 0.12, 0.96).normalize(), across: new THREE.Vector3(0.96, 0, 0.25).normalize(), thumb: new THREE.Vector3(0, -0.01, -0.028) }
}
const stripper = () => [box(13, 46, 4, [0, 0, -44], STEEL, 0.8), ...[0, 1, 2, 3, 4].flatMap((i) => cartridge(0, -20 + i * 10, 8, 5, 50))]

function hinged(body: THREE.Object3D, part: Swinging | undefined, x = part?.across ?? 0) {
  if (!part) return null
  const group = weld(part.parts)
  const [y, z] = part.pivot
  for (const mesh of group.children) mesh.position.set(-x / 1000, -y / 1000, -z / 1000)
  group.position.set(x / 1000, y / 1000, z / 1000)
  group.userData.rest = group.position.clone()
  body.add(group)
  return group
}

const models = new Map<Gun, Model>()

function modelOdd(gun: Odd, made = prop(gun)): Model {
  const { body, spot } = made
  const model: Model = {
    body, holds: { R: gripped(spot('rightGrip'), 'R'), L: gripped(spot('leftGrip'), 'L') }, clasp: null, fore: spot('leftGrip').position.clone(), muzzle: spot('muzzle').position.clone(), port: new THREE.Vector3(),
    long: gun !== 'nailgun', sight: spot('sights').position.y, butt: 0.1, tilt: 0, eye: 0, upright: false, style: 'tube', action: null, bolt: null, drum: null, trigger: null, hammer: null, mag: null, lid: null, round: null, strip: null,
    poses: {}, stroke: 0, rig: rigged(gun, made),
  }
  model.rig!({ draw: 0, cord: 0, spin: 0, squeeze: 0 })
  return model
}

const LOW = 0.014

const underway = new Map<Gun, Iterator<void, Model>>()

function* started(gun: Gun): Generator<void, Model> {
  dress()
  const model = isOdd(gun) ? modelOdd(gun) : yield* modelled(gun, BUILD[gun]())
  if (!isOdd(gun)) loosen(gun, [model.holds.R, model.holds.L])
  for (const shape of shapes(model.body)) {
    yield
    ship(shape)
  }
  models.set(gun, model)
  return model
}

function begun(gun: Gun) {
  if (!underway.has(gun)) underway.set(gun, started(gun))
  return underway.get(gun)!
}

export function advance(gun: Gun) {
  if (!models.has(gun) && !begun(gun).next().done) return false
  underway.delete(gun)
  return true
}

export function modelGun(gun: Gun): Model {
  const known = models.get(gun)
  if (known) return known
  const model = finish(begun(gun))
  underway.delete(gun)
  return model
}

const loose = new Map<Gun, { hold: Hold; solid: Hold['solid'] }[]>()

function loosen(gun: Gun, holds: Hold[]) {
  loose.set(gun, holds.map((hold) => ({ hold, solid: hold.solid })))
  for (const hold of holds) hold.solid = undefined
}

async function built(gun: Gun) {
  while (!advance(gun)) await pause()
}

export async function firm(gun: Gun) {
  await built(gun)
  const holds = loose.get(gun) ?? []
  loose.delete(gun)
  await shaped(holds.map(({ hold, solid }) => ({ ...hold, solid })), pause)
  for (const { hold, solid } of holds) hold.solid = solid
}

const plains = new Map<Gun, { model: Model; pieces: THREE.Object3D[] }>()
const waiting = new Map<Gun, Model>()

export const made = () => [...models.keys()]

export function free(gun: Gun) {
  for (const piece of plains.get(gun)?.pieces ?? models.get(gun)?.body.children ?? []) piece.traverse((node) => node instanceof THREE.Mesh && node.geometry.dispose())
  for (const kept of [models, loose, plains, waiting]) kept.delete(gun)
}

function reforged(gun: Gun) {
  if (isOdd(gun)) return casting(gun) && modelOdd(gun, furnished(gun, casting(gun)))
  const build = forged(gun)
  return build && finish(modelled(gun, build))
}

export async function prepare(gun: Gun) {
  await built(gun)
  await pause()
  const model = reforged(gun)
  if (!model) return
  await pause()
  await shaped([model.holds.R, model.holds.L, model.clasp?.hold], pause)
  await send(model.body)
  waiting.set(gun, model)
}

export function refit(gun: Gun) {
  const model = modelGun(gun)
  const plain = plains.get(gun) ?? { model: { ...model }, pieces: [...model.body.children] }
  plains.set(gun, plain)
  const made = waiting.get(gun) ?? reforged(gun)
  waiting.delete(gun)
  const next = made ?? plain.model
  const pieces = made ? [...made.body.children] : plain.pieces
  const old = [...model.body.children]
  model.body.clear()
  model.body.add(...pieces)
  Object.assign(model, next, { body: model.body })
  return () => {
    for (const piece of old) piece.traverse((node) => node instanceof THREE.Mesh && node.geometry.userData.forged && node.geometry.dispose())
  }
}

function* modelled(gun: Gun, build: Build): Generator<void, Model> {
  yield
  const { parts, action, bolt, pivot = [0, 0], fore, muzzle, port, long, style, sight, stroke = 0, butt, tilt = 0, eye = 0, upright = false } = build
  const { feed, strip, pellets, clip } = SHOTS[gun]
  const pieces = build.dot ? [...parts, ...lenses(...build.dot)] : parts
  const body = pieces[0]?.geometry.userData.forged ? weld(pieces) : yield* fused(pieces, fuse)
  yield
  const moving = hinged(body, action && { parts: action, pivot: [pivot[0], pivot[1]] }, pivot[2])
  const sliding = hinged(body, bolt && { parts: bolt, pivot: [0, 0] })
  const pull = build.finger ? metres(build.finger).z : build.trigger ? new THREE.Box3().setFromObject(new THREE.Group().add(...build.trigger.parts.map((part) => part.clone()))).getCenter(new THREE.Vector3()).z + 0.0095 : 0.026
  const [right, left] = (['R', 'L'] as const).map((side) => { const own = grip(gun, side); return own && clasped(own, side) })
  const main = right ?? handle(body, 'R', -0.036, -0.014, new THREE.Vector3(-0.001, -0.007, pull), long ? LOW : 0)
  const holds = { R: main, L: left ?? (!long ? support(main) : upright ? handle(body, 'L', fore[1] / 1000, fore[2] / 1000) : cradle(body, fore[2] / 1000)) }
  yield
  const drum = hinged(body, build.drum)
  if (drum && moving) {
    moving.add(drum)
    drum.position.sub(moving.position)
  }
  const mag = build.mag ? weld(build.mag) : null
  if (mag) body.add(mag)
  yield
  const [cover, trigger, hammer, link] = [build.lid, build.trigger, build.hammer, build.link].map((part) => hinged(body, part))
  yield
  if (trigger && !right) {
    const reach = new THREE.Box3().setFromObject(trigger)
    main.trigger!.set(-0.001, reach.min.y * 0.45 + reach.max.y * 0.55, (reach.min.z + reach.max.z) / 2 + 0.0095)
    if (build.finger) main.trigger!.copy(metres(build.finger))
  }
  if (build.palm && !right) {
    const { y, z } = metres(build.palm)
    main.palm.setY(y).setZ(z)
  }
  const loose = (pieces: THREE.Mesh[] | null) => {
    if (!pieces) return null
    const round = weld(pieces)
    round.visible = false
    body.add(round)
    return round
  }
  const round = loose(feed === 'cylinder' ? loader() : feed === 'break' ? (pellets > 1 ? Array.from({ length: clip }, (_, i) => shell((i - (clip - 1) / 2) * 23)).flat() : grenade()) : feed === 'shell' && pellets > 1 ? shell(0) : feed === 'gate' ? cartridge(0, 0, 9, 6, 30) : feed === 'shell' || feed === 'top' ? cartridge(0, 0, 12) : null)
  const model: Model = {
    body, fore: metres(fore), muzzle: metres([0, ...muzzle]), port: metres(port), long, style, tilt, upright, eye: eye / 1000, sight: sight / 1000, stroke: stroke / 1000,
    butt: butt ? butt / 1000 : -new THREE.Box3().setFromObject(body).min.z,
    action: moving, bolt: sliding, drum, link, trigger, hammer, mag, rounds: mag?.getObjectByName('rounds'), lid: cover, round, strip: loose(strip ? stripper() : null), poses: posed(build, mag, gun), tips: build.tips,
    holds, clasp: null,
  }
  yield
  const { poses } = model
  Object.assign(poses, drawn(gun, build.pull?.[0] === 'R' || SHOTS[gun].racks === 'R' ? 'R' : 'L', model.stroke, style === 'bolt'))
  const barrel = style === 'break' ? riding(gun, 'L', 'action') : riding(gun, 'barrel')
  if (barrel) poses.barrel = barrel
  if (barrel && feed === 'gate') poses.back = { ...barrel, at: barrel.at.clone().setZ(barrel.at.z - 0.058) }
  const lever = style === 'lever' && riding(gun, 'R', 'action', 'R')
  if (lever) poses.pull = poses.back = lever
  const top = riding(gun, 'lid', 'lid')
  if (top) poses.lid = top
  const slap = grip(gun, 'slap')
  if (slap) {
    const { palm, along, across } = clasped(slap, 'L')
    poses.slap = { at: palm, along, across, grip: slap }
  }
  const taken = feed === 'strip' ? model.strip : feed === 'top' ? round : null
  const foot = build.low && mag ? new THREE.Box3().setFromObject(mag).min.y : null
  const box = feed === 'mag' && mag && poses.mag && !grip(gun, 'mag') ? (foot === null ? beside(mag, poses.mag.at) : beside(mag, poses.mag.at, foot + 0.034, foot + 0.014)) : null
  const loaded = loosened(gun)
  const seat = (hold: Hold, spots: Partial<Record<Spot, readonly [number, number, number]>>, rides?: Pose['rides']) => {
    for (const [spot, at] of Object.entries(spots)) poses[spot as Spot] = { at: hold.palm.clone().add(metres(at)), along: hold.along.clone(), across: hold.across.clone(), rides, grip: loaded?.held }
  }
  const own = mag && held(gun, 'mag', poses, feed === 'clip' ? 'R' : 'L')
  if (own) {
    Object.assign(poses, own.poses)
    model.clasp = own.clasp
  } else if (box) model.clasp = { side: 'L', hold: box, off: poses.mag!.at.clone().negate() }
  else if (feed === 'clip' && mag && poses.mag) model.clasp = { side: 'R', hold: claw(mag), off: poses.mag.at.clone().negate() }
  else if (gun === 'bazooka' && mag) {
    const hold = tray(new THREE.Box3(metres([-18, 70, -640]), metres([18, 106, -520])), mag)
    seat(hold, { mag: [0, 0, 0], pulled: [0, -2, -330] })
    model.clasp = { side: 'L', hold, off: hold.palm.clone().negate() }
  } else if (build.held && mag) {
    const [left, bottom, right, top, z] = build.held
    const taken = claw(new THREE.Box3(metres([left, bottom, z - 40]), metres([right, top, z + 40])), 'L', gun === 'p90' ? 'above' : 'below', undefined, 0.02, mag)
    const hold = gun === 'sten' ? cupped(taken) : taken
    seat(hold, { mag: [0, 0, 0], pulled: build.drawn ?? [50, -70, -10] })
    model.clasp = { side: 'L', hold, off: hold.palm.clone().negate() }
  } else if (round && (feed === 'break' || feed === 'cylinder' || feed === 'gate' || feed === 'shell')) {
    const hold = loaded?.hold ?? claw(round, 'L', feed === 'shell' || feed === 'cylinder' ? 'below' : 'above', undefined, feed === 'shell' ? 0.034 : 0.02)
    if (feed === 'break') seat(hold, { pulled: [16, port[1] + 14, -70], breech: [0, port[1] - 3, 10] }, 'action')
    if (feed === 'cylinder') seat(hold, { breech: [18, 20, 4], pressed: [18, 20, 34] })
    if (feed === 'gate') seat(hold, { breech: [port[0] - 6, port[1] + 3, port[2] - 32], pressed: [port[0], port[1], port[2] + 28] })
    if (feed === 'shell') seat(hold, { under: [0, -34, 46], pushed: [0, -4, 80] })
    model.clasp = { side: 'L', hold, off: hold.palm.clone().negate(), grip: loaded?.held }
  } else if (round && feed === 'top' && !strip) {
    const hold = loaded?.hold ?? claw(round, 'R', 'below', 20 / 1000)
    seat(hold, { port: [-80, 104, -10], pressed: [-34, 88, 34] })
    model.clasp = { side: 'R', hold, off: hold.palm.clone().negate(), grip: loaded?.held }
  } else if (taken) {
    const grabbed = claw(taken)
    const hold = loaded?.hold ?? claw(taken, 'R', 'above', -34 / 1000)
    const slid = hold.palm.clone().sub(grabbed.palm)
    for (const spot of [poses.port, poses.pressed]) {
      spot?.at.add(slid)
      if (spot && loaded) Object.assign(spot, { along: hold.along.clone(), across: hold.across.clone(), grip: loaded.held })
    }
    model.clasp = { side: 'R', hold, off: hold.palm.clone().negate(), grip: loaded?.held }
  }
  return model
}

const bare = new WeakMap<THREE.Mesh, THREE.Material>()

export function gild(gun: Gun, on: boolean) {
  modelGun(gun).body.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const plain = bare.get(node) ?? (node.material as THREE.Material)
    bare.set(node, plain)
    node.material = on ? gilded(plain) : plain
  })
}

export function modelShot(gun: Gun) {
  dress()
  if (gun === 'm79') return weld(grenade())
  return gun === 'bazooka' ? weld(rocket()) : weld([lathe([[-210, 12], [-60, 17], [-20, 20], [-8, 13], [10, 17], [40, 41], [92, 40], [206, 11], [228, 3]], GREEN), ...[0, 1, 2, 3].map((i) => { const fin = box(2, 70, 60, [0, 0, -190], DARK, 0.6); fin.rotation.z = (i * Math.PI) / 4; return fin })])
}

export function modelKnife() {
  dress()
  return weld([
    plate([[55, -16], [200, -16], [235, -6, 8], [262, 12], [214, 12], [190, 17, 6], [55, 17]], 5.2, PARK, { bevel: 2.1 }), plate([[62, -17.4], [200, -17.4], [234, -7.4, 8], [258, 9], [234, -3, 8], [200, -12.6], [62, -12.6]], 2.4, STEEL, { bevel: 0.9 }),
    ...[-1, 1].flatMap((side) => [box(1, 4.4, 112, [side * 2.3, 6, 124], DARK, 0.4), stamp('U.S.M.C.', side * 2.7, -3, 78, 6, 'rgba(15, 15, 15, 0.6)')]),
    plate([[46, -34, 3], [54, -36, 3], [56, 26, 3], [48, 26, 3]], 20, DARK, { bevel: 1.6 }),
    lathe([[-68, 14], [-60, 16.6], [-30, 15.4], [0, 17.2], [28, 16], [46, 14]], LEATHER, { sides: 32 }), ...Array.from({ length: 8 }, (_, i) => hoop(-56 + i * 12.6, -54 + i * 12.6, 16.9, 13, HOLE)),
    lathe([[-84, 13], [-82, 16], [-71, 16], [-68, 14]], DARK), pin(0, -77, 2.4, 33, STEEL),
  ])
}

const LEVER: [number, number][] = [[4, 52], [20, 52], [33, 44], [38, 20], [38, -26]]

export function modelThrown(kind: Thrown) {
  dress()
  const upright = (meshes: THREE.Mesh[]) => meshes.map((mesh) => (mesh.geometry.rotateX(-Math.PI / 2), mesh))
  if (kind === 'claymore') return weld([box(200, 80, 32, [0, 98, -16], OLIVE, 6), ...[-68, 68].flatMap((x) => [-1, 1].map((lean) => { const leg = box(10, 64, 2, [0, 0, 0], PARK, 0.5); leg.rotation.x = lean * 0.55; leg.position.set(x, 32, -16 + lean * 17); return leg }))])
  const spoon = strap(LEVER, 2, 13, STEEL)
  const ring = Object.assign(weld([hoop(-1.4, 1.4, 14, 11, STEEL, 48, -24), rod(-1.6, 1.6, 48, 4.4, STEEL, -11), pin(48, 0, 1.6, 30, STEEL, 4)]), { name: 'ring' })
  if (kind === 'strike') return weld([...upright([rod(-62, 50, 0, 26, GREEN), rod(20, 40, 0, 26.6, RED), rod(-70, -62, 0, 27.5, PARK), rod(50, 58, 0, 27.5, PARK), rod(58, 68, 0, 10, STEEL)]), spoon]).add(ring)
  if (kind === 'flash') {
    const holes = Array.from({ length: 18 }, (_, i) => { const angle = (i / 6) * Math.PI * 2; const hole = pin(-26 + Math.floor(i / 6) * 26, 0, 5, 2.6, HOLE, 21); hole.rotation.y = angle; return hole })
    return weld([...upright([rod(-50, 44, 0, 22, DARK), lathe([[-60, 25], [-58, 27], [-48, 27], [-46, 25]], PARK, { sides: 6 }), lathe([[40, 25], [42, 27], [52, 27], [54, 25]], PARK, { sides: 6 }), rod(52, 62, 0, 9, STEEL)]), ...holes, spoon]).add(ring)
  }
  const rows: [y: number, out: number, lean: number][] = [[-33, 22, -0.66], [-20, 28.4, -0.32], [-6, 31, -0.06], [8, 30.2, 0.18], [21, 25.6, 0.48], [31, 18.6, 0.8]]
  const blocks = rows.flatMap(([y, out, lean]) => Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2
    const block = box((out * Math.PI * 2) / 8 - 2.6, 12.4, 9, [Math.sin(angle) * out, y, Math.cos(angle) * out], OLIVE, 2.6)
    block.rotation.set(-lean, angle, 0, 'YXZ')
    return block
  }))
  return weld([...upright([lathe([[-40, 12], [-36, 20], [-20, 28], [-4, 30.4], [12, 29], [28, 21], [40, 12]], PARK, { sides: 32 }), rod(36, 56, 0, 11, STEEL), hoop(39, 43, 12.4, 9, OLIVE)]), ...blocks, spoon]).add(ring)
}
