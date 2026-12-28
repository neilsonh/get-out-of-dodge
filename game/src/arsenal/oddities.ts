import * as THREE from 'three'
import type { Heavy, Odd } from '../oddments'
import { BEECH, box, BRASS, DARK, GREEN, grip, HOLE, hoop, lathe, loft, pin, plate, POLYMER, RED, rod, RUBBER, STAINLESS, STEEL, strap, TAN, WALNUT, weld, type Spot3 } from './smith'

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

function limb(name: string, at: Spot3, blade: THREE.Mesh, basis: [Spot3, Spot3, Spot3], tip: Spot3) {
  const turn = new THREE.Matrix4().makeBasis(...(basis.map((way) => new THREE.Vector3(...way)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]))
  blade.geometry.applyMatrix4(turn)
  if (turn.determinant() < 0) turnOver(blade.geometry)
  const group = part(name, [blade], spot(`${name}Tip`, tip))
  group.position.set(...at).multiplyScalar(MM)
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
  const [left, right] = [1, -1].map((side) => limb(side > 0 ? 'limbA' : 'limbB', [side * 34, 46, 330], strap([[0, 0], [90, 8], [180, 0], [270, -36]], 7, 28, DARK), [[0, 1, 0], [0, 0, 1], [side, 0, 0]], [side * 268, 0, -40]))
  const body = part('crossbow', [
    loft([[-338, -36, 39, 17], [-240, -28, 34, 18], [-120, -6, 20, 15.5], [-30, 11, 21, 18], [6, 19, 26, 22], [270, 23, 22, 21], [324, 24, 21, 20]], WALNUT, 2.8), box(48, 32, 90, [0, 24, 44], DARK, 2), box(72, 35, 13, [0, 46, 330], DARK, 1),
    strap([[60, 15], [50, -20], [0, -38], [-70, -42], [-128, -38]], 6, 11, DARK), ...[-24, 24].map((x) => strap([[322, 24], [380, 22], [450, 22]], 8, 9, DARK, x)), pin(22, 450, 5, 56, DARK), pin(24, 150, 5, 72, DARK),
    ...[-1, 1].map((side) => box(8, 26, 7, [side * 5.8, 58, 9], DARK, 1)), box(2.4, 24, 3, [0, 57, 318], BRASS, 0.8), hoop(284, 312, 29, 24, TAN, 23),
  ], left, right,
  spot('rightGrip', [0, -26, -84], [0.4, -0.5, 0.77], [0, 0.84, 0.55], { radius: 25 }), spot('leftGrip', [0, 20, 196], [-1, 0, 0], [0, 0, 1], { radius: 23, slant: 0.5 }),
  spot('muzzle', [0, 47, 346]), spot('sights', [0, 69, 0]), spot('nockFree', [0, 49, 290]), spot('nockDrawn', [0, 49, 58]),
  part('tool', [...upright([rod(26, 182, 0, 6, DARK), rod(180, 268, 0, 11, WALNUT)]), box(66, 12, 14, [0, 30, 0], DARK, 2), ...[-30, 30].map((x) => box(6, 134, 12, [x, -34, -4], DARK, 2)), ...[-12, 12].map((x) => box(6, 34, 6, [x, 10, 8], DARK, 2))], spot('toolGrip', [0, 222, 0], [0.2, 0, 1], [0, 1, 0], { radius: 11 })))
  const loaded = part('load', shaft(-120, 138, 6, 82), spot('boltGrip', [0, 12, -6], [0.72, -0.55, 0.42], [0.3, 0, -1], { radius: 15 }))
  loaded.position.set(0, 0.047, 0.18)
  body.add(loaded)
  return body
}

const bow = () => {
  const curve = [[0, 0], [150, 26], [320, 14], [480, -40], [570, -66], [610, -52]] as [number, number][]
  const limbs = [1, -1].map((side) => limb(side > 0 ? 'limbA' : 'limbB', [0, side * 130, -6], strap(curve, 9, 34, BEECH), [[1, 0, 0], [0, 0, 1], [0, side, 0]], [0, side * 606, -54]))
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
  const strip = part('load', [plate([[66, 6], [72, 0], [-52, -140], [-64, -134]], 8, TAN, { bevel: 0.4 }), ...Array.from({ length: 12 }, (_, i) => box(9.4, 2.4, 8, [0, -4 - i * 11.4, 68 - i * 10], BRASS, 0.4))], spot('stripGrip', [0, -112, -26], [-0.35, 0.25, 0.9], [0, 0.95, 0.3], { radius: 11 }))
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
spot('cordRest', [58, 44, 214]), spot('pull', [66, 66, 200], [-0.1, -0.7, 0.7], [-1, 0, 0]), spot('back', [30, 210, -60], [-0.1, -0.5, 0.85], [-1, 0, 0]), spot('mouth', [-34, 74, 138]), spot('hang', [-10, -150, 150]))

function toggle() {
  const bar = part('cord', [pin(0, 0, 7, 62, DARK)], spot('cordGrip', [0, 0, 0], [0, -0.6, 0.8], [1, 0, 0], { radius: 8 }))
  bar.position.set(0.058, 0.044, 0.214)
  return bar
}

const bottle = () => part('round', [...upright([lathe([[-70, 34], [-66, 38], [40, 38], [62, 16], [86, 13], [88, 9]], GREEN)]), box(30, 40, 2, [0, -14, 38], TAN, 1)], spot('canGrip', [0, -10, 0], [0.5, 0, 0.86], [0, 1, 0], { radius: 38 }))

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
], spot('rightGrip', [0, 24, -14], [0, 0, 1], [0, 1, 0], { radius: 17, slant: -0.2 }), spot('leftGrip', [0, -62, -12], [0, 0, 1], [0, 1, 0], { radius: 17, slant: -0.2 }), spot('tip', [0, 700, 0]))

export const ODDITIES: Record<Odd | Heavy, () => THREE.Object3D> = { bow, crossbow, nailgun, chainsaw, sword, golf, guitar }
export const missile = (kind: Exclude<Odd, 'chainsaw'>) => weld(kind === 'nailgun' ? [rod(-60, 0, 0, 1.9, STEEL), rod(-62, -59, 0, 4.6, STEEL)] : kind === 'bow' ? shaft(-720, 0, 3.6, 70) : shaft(-284, 0, 6, 82))
