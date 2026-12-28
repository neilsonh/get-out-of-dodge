import * as THREE from 'three'
import type { Heavy, Odd } from '../oddments'
import { bar, BEECH, box, BRASS, DARK, GREEN, grip, guard, HOLE, hoop, lathe, loft, OLIVE, pin, plate, POLYMER, RED, rod, RUBBER, STAINLESS, STEEL, strap, TAN, WALNUT, weld, type Spot3 } from './smith'

const MM = 0.001

function spot(name: string, [x, y, z]: Spot3, along: Spot3 = [0, 0, 1], across: Spot3 = [0, 1, 0], notes: object = {}) {
  const node = Object.assign(new THREE.Object3D(), { name, userData: notes })
  const front = new THREE.Vector3(...along).normalize()
  const side = new THREE.Vector3(...across).cross(front).normalize()
  node.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, front.clone().cross(side), front))
  node.position.set(x, y, z).multiplyScalar(MM)
  return node
}

const part = (name: string, meshes: THREE.Mesh[], ...inside: THREE.Object3D[]) => {
  const group = Object.assign(weld(meshes), { name })
  if (inside.length) group.add(...inside)
  return group
}

function limb(name: string, at: Spot3, blade: THREE.Mesh, basis: [Spot3, Spot3, Spot3], tip: Spot3, bend: Spot3) {
  const turn = new THREE.Matrix4().makeBasis(...(basis.map((way) => new THREE.Vector3(...way)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]))
  blade.geometry.applyMatrix4(turn)
  if (turn.determinant() < 0) turnOver(blade.geometry)
  const group = part(name, [blade], spot(`${name}Tip`, tip))
  group.position.set(...at).multiplyScalar(MM)
  group.userData.bend = bend
  return group
}

const upright = (meshes: THREE.Mesh[]) => meshes.map((mesh) => (mesh.geometry.rotateX(-Math.PI / 2), mesh))
const vanes = (z: number, long: number, tall: number) => [0, 1, 2].map((i) => {
  const vane = plate([[z, 0], [z + long, 0], [z + long * 0.8, tall * 0.5], [z + long * 0.1, tall]], 0.8, i ? RUBBER : RED, { bevel: 0 })
  vane.rotation.z = (i * Math.PI * 2) / 3
  return vane
})
const shaft = (from: number, to: number, radius: number, vane: number) => [rod(from, to, 0, radius, DARK), lathe([[to, radius], [to + 6, radius + 1.6], [to + 26, 0.4]], STEEL), ...vanes(from + 10, vane, 13)]

const crossbow = () => {
  const [left, right] = [1, -1].map((side) => limb(side > 0 ? 'limbA' : 'limbB', [side * 34, 46, 330], strap([[0, 0], [90, 4], [180, -8], [270, -34]], 9, 34, DARK), [[0, 1, 0], [0, 0, 1], [side, 0, 0]], [side * 270, 2, -34], [0, side * 0.42, 0]))
  const body = part('crossbow', [
    loft([[-320, -30, 52, 17], [-250, -22, 40, 17], [-150, -4, 24, 16], [-60, 14, 21, 17], [40, 20, 20, 19], [200, 22, 19, 21], [310, 30, 14, 18]], OLIVE, 3), loft([[-320, -30, 53, 18], [-332, -30, 51, 16]], HOLE), grip(POLYMER, 96, 0.28), guard(4, 66, 4, 25, DARK, 11),
    strap([[33, 8], [36, -1], [34, -8], [40, -16]], 4.4, 8, STEEL), bar([[11, 44, 1], [11, 32]], 20, 330, DARK, 0.8), box(4, 5, 300, [0, 43.4, 180], HOLE, 0.8), box(30, 20, 46, [0, 46, 40], DARK, 3), box(74, 26, 28, [0, 44, 328], DARK, 3),
    strap([[336, 34], [372, 34], [404, 34]], 5, 5, STEEL, 34), strap([[336, 34], [372, 34], [404, 34]], 5, 5, STEEL, -34), pin(34, 404, 3, 72, STEEL), box(12, 24, 8, [0, 62, 24], DARK, 2), hoop(20, 28, 7, 3, DARK, 78), box(2.2, 26, 3, [0, 62, 326], DARK, 0.5), pin(76, 326, 1.8, 3, BRASS),
  ], left, right,
  spot('rightGrip', [0, -36, -12], [0, -0.1, 1], [0, 1, 0.24], { radius: 17, slant: -0.12, finger: [0, 0, 44] }), spot('leftGrip', [0, 20, 190], [-1, 0, 0], [0, 0, 1], { radius: 21, slant: 0.5 }),
  spot('muzzle', [0, 50, 420]), spot('sights', [0, 78, 0]), spot('nockFree', [0, 48, 292]), spot('nockDrawn', [0, 48, 58]), spot('pull', [-14, 66, 268], [0.25, -0.6, 0.75], [1, 0, -0.3]), spot('back', [-14, 68, 40], [0.25, -0.6, 0.75], [1, 0, -0.3]), spot('hang', [0, 0, 0]))
  const loaded = part('load', shaft(-196, 158, 4, 46))
  loaded.position.set(0, 0.048, 0.262)
  body.add(loaded)
  return body
}

const bow = () => {
  const curve = [[0, 0], [150, 26], [320, 14], [480, -40], [570, -66], [610, -52]] as [number, number][]
  const limbs = [1, -1].map((side) => limb(side > 0 ? 'limbA' : 'limbB', [0, side * 130, -6], strap(curve, 9, 34, BEECH), [[1, 0, 0], [0, 0, 1], [0, side, 0]], [0, side * 606, -54], [side * -0.3, 0, 0]))
  const body = part('bow', [
    ...upright([loft([[-150, 0, 13, 15], [-96, 8, 17, 15], [-52, 8, 19, 13], [-20, 2, 17, 14], [20, 2, 17, 14], [54, 10, 17, 10], [100, 8, 17, 14], [150, 0, 13, 15]], WALNUT, 2.6)]), box(12, 3, 16, [10, 40, 0], RUBBER, 1),
  ], ...limbs, spot('leftGrip', [0, 0, 2], [0, 0, 1], [0, 1, 0], { radius: 16, slant: -0.1 }), spot('rightGrip', [0, -36, -200], [0, 0, 1], [0, 1, 0], { radius: 8 }), spot('muzzle', [12, 46, 40]), spot('nockFree', [0, 46, -190]), spot('nockDrawn', [0, 46, -610]))
  const loaded = part('load', shaft(0, 720, 3.6, 70))
  body.add(loaded)
  return body
}

function turnOver(geometry: THREE.BufferGeometry) {
  for (const { array, itemSize, count } of Object.values(geometry.attributes) as THREE.BufferAttribute[]) {
    for (let i = 0; i < count; i += 3) for (let k = 0; k < itemSize; k++) {
      const [a, b] = [i * itemSize + k, (i + 1) * itemSize + k]
      ;[array[a], array[b]] = [array[b], array[a]]
    }
  }
}

const nailgun = () => part('nailgun', [
  grip(RUBBER, 104, 0.1), box(46, 60, 96, [0, 38, 4], BRASS, 12), box(48, 44, 70, [0, 42, 62], DARK, 9), rod(94, 150, 38, 13, DARK), rod(148, 176, 38, 8, STEEL), box(18, 5, 22, [0, 24, 166], STEEL, 1),
  box(50, 40, 92, [0, -118, -6], DARK, 7), box(40, 18, 60, [0, -146, -6], BRASS, 5), strap([[30, 12], [34, 2], [33, -8], [38, -16]], 5, 10, RED), plate([[148, 26], [160, 12], [54, -112], [30, -112], [30, -96]], 14, STEEL, { bevel: 1 }), hoop(150, 152, 7, 3, DARK, 58), box(3, 10, 3, [0, 72, 130], DARK, 0.6), box(16, 10, 6, [0, 70, -30], DARK, 1),
],
spot('rightGrip', [0, -36, -8], [0, -0.08, 1], [0, 1, 0.1], { radius: 18, slant: -0.12, finger: [0, 0, 42] }), spot('leftGrip', [0, -44, -6], [-0.1, -0.1, 1], [0, 1, 0.1], { radius: 32, slant: -0.25 }), spot('muzzle', [0, 38, 178]), spot('sights', [0, 78, 0]),
spot('pull', [26, -96, 60], [-0.5, 0.3, 0.8], [0.2, 0.9, 0.4]), spot('back', [26, -122, 24], [-0.5, 0.3, 0.8], [0.2, 0.9, 0.4]), spot('mouth', [60, -60, -20]),
(() => {
  const strip = part('load', [plate([[66, 6], [72, 0], [-52, -140], [-64, -134]], 8, TAN, { bevel: 0.4 }), ...Array.from({ length: 12 }, (_, i) => box(9.4, 2.4, 8, [0, -4 - i * 11.4, 68 - i * 10], BRASS, 0.4))])
  strip.position.set(0, 0.018, 0.082)
  return strip
})())

const teeth = (side: 1 | -1) => Array.from({ length: 27 }, (_, i) => plate([[318 + i * 15, 0], [328 + i * 15, 0], [side > 0 ? 326 + i * 15 : 320 + i * 15, side * 7]], 6, STEEL, { bevel: 0 })).map((mesh) => (mesh.geometry.translate(0, (side > 0 ? 22 : -32) / 1000, 0), mesh))

const chainsaw = () => part('chainsaw', [
  box(118, 112, 210, [0, 4, 188], RED, 20), box(96, 36, 150, [0, 62, 176], RED, 14), box(122, 60, 70, [0, -22, 250], DARK, 10), box(8, 74, 90, [62, 0, 176], DARK, 4), ...[0, 1, 2, 3, 4].map((i) => box(3, 5, 66, [66, 22 - i * 11, 176], HOLE, 1)),
  strap([[92, 40], [30, 44], [-30, 16], [-62, -34], [-40, -62], [90, -52]], 26, 28, POLYMER), strap([[6, 10], [16, 0], [14, -14]], 5, 9, DARK),
  strap([[118, -40], [126, 60], [134, 112]], 15, 15, POLYMER, 70), strap([[118, -40], [126, 60], [134, 112]], 15, 15, POLYMER, -70), pin(112, 134, 10.5, 148, RUBBER), plate([[196, 78], [206, 78], [222, 150, 8], [210, 152, 8]], 104, DARK, { bevel: 2 }),
  plate([[284, 20], [700, 20, 24], [736, -5, 16], [700, -30, 24], [284, -30]], 5, STAINLESS, { bevel: 0.6 }), pin(52, 118, 15, 12, DARK, -52),
],
part('chainTop', teeth(1)), part('chainLow', teeth(-1)), toggle(),
Object.assign(bottle(), { visible: false }),
spot('rightGrip', [0, 26, -16], [0, -0.62, 0.78], [0, 0.78, 0.62], { radius: 15, slant: 0, finger: [0, 0, 12] }), spot('leftGrip', [10, 112, 134], [0, -0.15, 1], [-1, 0, 0], { radius: 11, slant: 0 }), spot('muzzle', [0, -5, 700]), spot('sights', [0, 160, 0]),
spot('cordRest', [58, 44, 214]), spot('pull', [66, 66, 200], [-0.1, -0.7, 0.7], [-1, 0, 0]), spot('back', [30, 210, -60], [-0.1, -0.5, 0.85], [-1, 0, 0]), spot('mouth', [-52, 150, 118]), spot('hang', [-10, -150, 150]))

function toggle() {
  const bar = part('cord', [pin(0, 0, 7, 62, DARK)])
  bar.position.set(0.058, 0.044, 0.214)
  return bar
}

const bottle = () => part('round', [...upright([lathe([[-70, 34], [-66, 38], [40, 38], [62, 16], [86, 13], [88, 9]], GREEN)]), box(30, 40, 2, [0, -14, 38], TAN, 1)])

const sword = () => part('sword', [
  ...upright([lathe([[-168, 10], [-160, 17], [-146, 17], [-138, 11]], BRASS), lathe([[-140, 13], [-60, 15], [36, 13]], RUBBER, { sides: 12 }), ...Array.from({ length: 11 }, (_, i) => hoop(-132 + i * 15, -129 + i * 15, 16, 12, BRASS))]),
  box(26, 16, 190, [0, 46, 0], BRASS, 5), plate([[-24, 54], [24, 54], [19, 760], [0, 846], [-19, 760]], 7, STAINLESS, { bevel: 2.6 }), box(3, 620, 8, [2.4, 372, 0], DARK, 1), box(3, 620, 8, [-2.4, 372, 0], DARK, 1),
], spot('rightGrip', [0, 6, 0], [0, 0, 1], [0, 1, 0], { radius: 15, slant: -0.25 }), spot('leftGrip', [0, -88, 0], [0, 0, 1], [0, 1, 0], { radius: 15, slant: -0.25 }), spot('tip', [0, 846, 0]))

const golf = () => part('golf', [
  ...upright([lathe([[-160, 13], [-156, 14], [90, 10.5], [94, 9]], RUBBER), lathe([[92, 7.6], [700, 4.8]], STEEL), rod(696, 740, 0, 7, DARK)]),
  plate([[-14, 726], [10, 724], [76, 716, 6], [86, 746, 12], [74, 778, 8], [-12, 756, 6]], 15, STAINLESS, { bevel: 3 }), ...[0, 1, 2, 3, 4].map((i) => box(1, 1.6, 52, [8, 732 + i * 7, 38], HOLE, 0.3)),
], spot('rightGrip', [0, 14, 0], [0, 0, 1], [0, 1, 0], { radius: 12, slant: -0.3 }), spot('leftGrip', [0, -72, 0], [0, 0, 1], [0, 1, 0], { radius: 13, slant: -0.3 }), spot('tip', [0, 750, 30]))

const guitar = () => part('guitar', [
  box(18, 430, 44, [0, 110, 0], WALNUT, 8), box(6, 440, 46, [10, 116, 0], HOLE, 1), ...Array.from({ length: 11 }, (_, i) => box(1.6, 1.6, 46, [13.4, -84 + i * 34, 0], STEEL, 0.5)), plate([[-28, -100], [28, -100], [38, -240, 10], [-38, -240, 10]], 15, WALNUT, { bevel: 2 }), ...[-1, 1].flatMap((side) => [0, 1, 2].map((i) => pin(-130 - i * 36, side * 42, 8, 9, STAINLESS))),
  ...[-1, 1].map((side) => plate([[-60, 300, 40], [60, 300, 40], [142, 330, 60], [104, 470, 40], [190, 560, 80], [150, 760, 90], [-150, 760, 90], [-190, 560, 80], [-104, 470, 40], [-142, 330, 60]], 4, side > 0 ? BEECH : WALNUT, { x: side * 46, bevel: 1 })),
  plate([[-60, 302, 40], [60, 302, 40], [140, 332, 60], [102, 470, 40], [188, 560, 80], [148, 758, 90], [-148, 758, 90], [-188, 560, 80], [-102, 470, 40], [-140, 332, 60]], 90, WALNUT, { bevel: 1 }), pin(480, 0, 48, 2, HOLE, 48.4), box(12, 12, 130, [52, 640, 0], WALNUT, 2), ...[-15, -9, -3, 3, 9, 15].map((z) => box(0.9, 740, 0.9, [16, 270, z], STAINLESS, 0.2)),
], spot('rightGrip', [0, 30, 0], [0, 0, 1], [0, 1, 0], { radius: 20, slant: -0.2 }), spot('leftGrip', [0, -64, 0], [0, 0, 1], [0, 1, 0], { radius: 20, slant: -0.2 }), spot('tip', [0, 700, 0]))

export const ODDITIES: Record<Odd | Heavy, () => THREE.Object3D> = { bow, crossbow, nailgun, chainsaw, sword, golf, guitar }
export const missile = (kind: Exclude<Odd, 'chainsaw'>) => weld(kind === 'nailgun' ? [rod(-60, 0, 0, 1.9, STEEL), rod(-62, -59, 0, 4.6, STEEL)] : kind === 'bow' ? shaft(-720, 0, 3.6, 70) : shaft(-354, 0, 4, 46))
