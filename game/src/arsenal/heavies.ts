import * as THREE from 'three'
import type { Build } from './build'
import { barrel, butt, heel, hooded, knurled, peep, post, sling, winged, wrist, aperture } from './parts'
import { bar, beam, BEECH, BLUED, bore, box, BRASS, COPPER, DARK, engraved, GREEN, grip, guard, HOLE, hoop, lathe, loft, magazine, OLIVE, PARK, pin, plate, POLYMER, pressed, RED, ridges, rivets, rod, round, screws, shaped, STAINLESS, stamp, STEEL, strap, WALNUT } from './smith'

type Pair = [number, number]
const pull = (y = 18, material = STEEL) => ({ pivot: [y, 34] as Pair, parts: [strap([[33, y - 3], [36, y - 12], [35, y - 21], [41, y - 31]], 4.4, 8, material)] })
const curved = (z = 16) => strap([[z - 4, 4], [z - 1, -6], [z - 2, -14], [z + 4, -23]], 4.4, 8, STEEL)
const pistolGrip = (material: THREE.Material = POLYMER) => grip(material, 0, 0, [[-6, -8, 23, 12], [12, -8, 20, 13.5], [34, -14, 22, 15], [62, -24, 21, 15.5], [90, -34, 23, 16], [100, -36, 21, 13.5]])
const around = (count: number, radius: number, y: number, make: (angle: number, x: number, up: number) => THREE.Mesh) => Array.from({ length: count }, (_, i) => {
  const angle = (i / count) * Math.PI * 2
  return make(angle, Math.sin(angle) * radius, y + Math.cos(angle) * radius)
})
const coil = (from: number, to: number, y: number, radius: number, turns: number, thick: number, material: THREE.Material) => {
  const points = Array.from({ length: turns * 14 + 1 }, (_, i) => new THREE.Vector3(Math.cos((i / 14) * Math.PI * 2) * radius, y + Math.sin((i / 14) * Math.PI * 2) * radius, from + ((to - from) * i) / (turns * 14)))
  return shaped(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), turns * 14, thick, 6).scale(0.001, 0.001, 0.001), material)
}

const coach = (): Build => ({
  parts: [
    loft([[-6, 12, 21, 17], [-34, 5, 22, 17], ...wrist.slice(1)], WALNUT), loft(heel(-325, -55, 61, 21.5, 12), HOLE),
    plate([[-30, 34, 5], [-26, 14, 4], [-8, -4, 4], [44, -6, 3], [70, -2, 3], [72, 22, 1], [22, 24, 1], [20, 56, 3], [4, 60, 5], [-14, 52, 6]], 44, STAINLESS, { bevel: 5 }), ...screws(12, 0, 4, 21.4), ...screws(4, 56, 6, 21.4), ...screws(28, -8, 3, 21.4),
    ...[-1, 1].map((side) => lathe([[-9, 4], [-6, 9], [0, 13], [8, 15], [21, 15.4]], STAINLESS, { y: 42, x: side * 10.8 })), strap([[-34, 48], [-14, 54], [6, 58]], 5, 9, DARK), plate([[-34, 46, 2], [-20, 52, 2], [-18, 57, 3], [-30, 55, 3], [-38, 49, 3]], 13, DARK, { bevel: 1.2 }), ...[0, 1, 2, 3].map((i) => box(13.4, 1, 1.2, [0, 56 - i * 1.7, -23 - i * 3.6], HOLE, 0.2)), pin(57, 2, 3, 20, STEEL), ...[-1, 1].flatMap((side) => [strap([[-14, 20], [16, 8], [50, 6]], 1.2, 1, HOLE, side * 22), strap([[-10, 32], [14, 20], [54, 14]], 1.2, 1, HOLE, side * 22)]), guard(-20, 46, -4, 28, BLUED, 12), curved(8), curved(26), ...sling(-280, -112), stamp('STEVENS', 22, 22, 0, 8, 'rgba(40, 40, 40, 0.7)'),
  ],
  pivot: [4, 58],
  action: [
    ...[-1, 1].flatMap((side) => [lathe([[23, 13.4], [70, 13.2], [160, 11.6], [520, 11], [522, 10]], BLUED, { y: 41, x: side * 11.6 }), hoop(521, 523, 11, 9.2, STEEL, 41, side * 11.6), rod(22.2, 23.2, 41, 10.4, BRASS, side * 11.6), rod(21.8, 22.4, 41, 3.2, COPPER, side * 11.6)]),
    ...[-1, 1].map((side) => bore(521.6, 41, 9.2).translateX(side * 0.0116)), box(9, 4, 500, [0, 50.5, 272], BLUED, 1), pin(55, 514, 2.4, 2.4, BRASS), box(14, 20, 40, [0, 27, 46], STEEL, 2),
    loft([[74, 26, 15, 18], [90, 22, 19, 22], [200, 23, 17, 21], [262, 27, 12, 17], [272, 29, 9, 13]], WALNUT, 2.6),
  ],
  fore: [0, 2, 168], muzzle: [41, 524], port: [0, 44, 10], long: true, style: 'break', sight: 60,
  poses: { breech: { at: [40, 58, -6], along: [-0.45, -0.2, 0.9], across: [0, 1, 0.1], rides: 'action' }, barrel: { at: [8, -14, 168], along: [-0.55, 0.15, 0.85], across: [0.85, 0, 0.5], rides: 'action' } },
})

const trench = (): Build => ({
  parts: [
    loft([[-6, 10, 22, 16], [-34, 4, 22, 16.5], ...wrist.slice(1)], WALNUT), loft(heel(-325, -55, 61, 21.5), PARK), ...sling(-280, -112),
    plate([[-40, 40, 5], [-34, 16, 5], [-14, -4, 4], [66, -6, 2], [138, 0, 2], [142, 46, 1], [-20, 46, 3], [-36, 44, 3]], 32, PARK, { bevel: 2 }), pressed(-26, 142, 43, 60, 15.4, [134], 22, 8, PARK), rod(-40, -14, 49, 6.4, STEEL), engraved('MODEL 97', 60.4, 92, 5), box(18, 1, 1.2, [0, 60.2, 44], HOLE, 0.2), box(18, 1, 1.2, [0, 60.2, 122], HOLE, 0.2), strap([[-40, 41], [-62, 25], [-92, 9]], 3, 12, PARK), ...[-1, 1].map((side) => box(0.9, 1.2, 160, [side * 16, 45.4, 58], HOLE, 0.2)), ...screws(8, 8, 4, 16), ...screws(10, 118, 3, 16), guard(-22, 44, -4, 27, PARK, 12), curved(16),
    lathe([[140, 14], [156, 13], [520, 11], [522, 10]], PARK, { y: 44 }), hoop(520, 523, 11, 9.2, PARK, 44), bore(521.8, 44, 9.2), rod(140, 408, 17, 10.4, PARK), rod(406, 414, 17, 11.4, PARK),
    beam([[0, 63, 4], [16, 59, 8], [19, 42, 3], [17, 42], [14.6, 57, 7], [0, 60.6, 4], [-14.6, 57, 7], [-17, 42], [-19, 42, 3], [-16, 59, 8]], 168, 470, PARK), ...[0, 1, 2, 3, 4, 5].flatMap((i) => [-1, 0, 1].map((side) => { const hole = box(9, 3, 18, [side * 12.6, side ? 58.6 : 61.6, 196 + i * 42], HOLE, 1.4); hole.rotation.z = -side * 0.72; return hole })),
    ...[186, 446].map((z) => bar([[0, 66, 3], [17, 61, 8], [20, 44, 4], [17, 34, 3]], z, z + 9, PARK, 0.8)), plate([[414, 4, 1], [430, 0, 2], [474, 2, 2], [478, 34], [414, 34]], 15, PARK), rod(470, 498, 12, 7, PARK), ...sling(436, 0), pin(57, 510, 2.6, 2.6, BRASS), box(2, 17, 62, [-16.2, 44, 84], HOLE, 1.4),
    stamp('WINCHESTER\nMODEL 1897  12 GA', 16, 38, 60, 7), stamp('U.S.', 16, 16, 98, 8),
  ],
  pivot: [0, 0],
  action: [
    loft([[186, 17, 18, 19], [196, 17, 21, 22], [292, 17, 21, 22], [302, 17, 18, 19]], WALNUT, 2.2), ...Array.from({ length: 11 }, (_, i) => hoop(203 + i * 8.4, 205.6 + i * 8.4, 22.4, 20, HOLE, 17)), box(4, 8, 74, [15, 20, 152], STEEL, 1), box(4, 8, 74, [-15, 20, 152], STEEL, 1), box(3, 14, 58, [-15.6, 44, 84], STEEL, 1),
  ],
  hammer: { pivot: [34, -30], parts: [plate([[-36, 30, 2], [-22, 32, 2], [-24, 50, 2], [-32, 54, 2], [-38, 46, 3]], 8, STEEL), plate([[-32, 47, 2], [-36, 54, 2], [-52, 56.5, 2], [-53, 52, 2], [-39, 46, 2]], 12, STEEL, { bevel: 1.4 }), ...[0, 1, 2, 3].map((i) => box(12.6, 1, 1.2, [0, 56.2 - i * 0.5, -49 + i * 3.4], HOLE, 0.2))] },
  fore: [0, -8, 244], muzzle: [44, 524], port: [-16, 48, 84], long: true, style: 'pump', sight: 62, stroke: 78,
  poses: { under: { at: [12, -76, 78], along: [-0.55, 0.15, 0.85], across: [0.85, 0, 0.5] }, pushed: { at: [4, -40, 112], along: [-0.55, 0.15, 0.85], across: [0.85, 0, 0.5] } },
})

const aa12 = (): Build => ({
  parts: [
    beam([[15, 82, 3], [20, 74, 3], [20, 30, 3], [-20, 30, 3], [-20, 74, 3], [-15, 82, 3]], -300, 208, DARK, 1.6), loft([[-290, 40, 46, 20], [-304, 8, 72, 21], [-326, 2, 74, 21]], POLYMER, 4), loft(heel(-326, 2, 74, 21, 14), HOLE), plate([[-292, 36], [-280, -40, 8], [-228, -8, 14], [-96, 6, 8], [-60, 30]], 30, POLYMER, { bevel: 4 }),
    plate([[-64, 34], [-52, 8, 5], [72, 4, 3], [78, 34]], 32, POLYMER, { bevel: 3 }), pistolGrip(), guard(3, 74, 5, 30, POLYMER, 14), loft([[176, 40, 22, 21], [190, 36, 28, 25], [330, 36, 28, 25], [346, 40, 22, 21]], POLYMER, 3.8), ...ridges(8, 206, 16, 50.6, 26, 30, HOLE, 3),
    barrel(340, 470, 48, 14, 13, DARK), bore(470, 48, 9.3), plate([[380, 40], [410, 40], [404, 84], [386, 84]], 15, DARK), ...winged(395, 80, 20, DARK), box(12, 12, 200, [0, 86, -20], DARK, 2), ...peep(-96, 86, 100, 11.6, DARK), ...knurled(94, -96, 8.6, 7, 18, DARK, 22), plate([[-292, 80], [-292, 88, 3], [-122, 88, 3], [-118, 80]], 22, DARK, { bevel: 1.4 }), ...ridges(12, -270, 11, 16, 1.4, 88, HOLE, 3), ...[-1, 1].flatMap((side) => [plate([[-276, 38, 5], [-276, 70, 5], [-92, 70, 5], [-92, 38, 5]], 1.6, DARK, { x: side * 20, bevel: 0.6 }), ...Array.from({ length: 5 }, (_, i) => box(1, 20, 4, [side * 20.9, 54, -262 + i * 11], HOLE, 0.5)), box(0.9, 1.4, 500, [side * 20, 33, -46], HOLE, 0.2), ...[-284, -80, 60, 196].flatMap((z) => [36, 72].map((y) => pin(y, z, 3, 2, STEEL, side * 20)))]), engraved('AA-12', 82.4, -66, 6),
    box(2.4, 20, 68, [-19.4, 54, 112], HOLE, 1.6), pin(20, -40, 4, 33), pin(18, 66, 4, 33), stamp('AA-12\n12 GA', 20, 56, -60, 12), ...screws(44, -240, 4, 20), ...screws(44, 180, 4, 20),
  ],
  action: [box(18, 12, 16, [0, 97, 140], DARK, 3), box(8, 12, 12, [0, 90, 140], DARK, 1)],
  bolt: [box(3, 17, 62, [-18.8, 54, 112], STEEL, 1.4)],
  mag: [pin(-54, 118, 73, 62, POLYMER), pin(-54, 118, 66, 66, DARK), pin(-54, 118, 20, 69, POLYMER), ...around(10, 48, -54, (angle, side, up) => { const rib = box(68, 20, 5, [0, up, 118 + side], POLYMER, 1.4); rib.rotation.x = angle; return rib }), plate([[88, 34], [86, 2], [150, 2], [148, 34]], 34, POLYMER, { bevel: 2 })],
  trigger: pull(17, DARK), fore: [0, 2, 262], muzzle: [48, 471], port: [-22, 56, 112], long: true, style: 'gas', sight: 100, stroke: 66, pull: ['over', 0, 114, 132],
})

const bar1918 = (): Build => ({
  parts: [
    loft(butt(-334, -66, 22, 60, 60, 20), WALNUT), loft(heel(-334, -38, 60, 20), PARK), loft([[-58, 20, 20, 16], [-72, 18, 22, 17]], WALNUT),
    beam([[19, 60, 1], [19, 8, 2], [-19, 8, 2], [-19, 60, 1]], -66, 196, PARK, 1.6), pressed(-70, 196, 57, 74, 18.6, [186, -14], 26, 11, PARK), engraved('BROWNING\nBAR CAL .30\nM1918A2\n548213', 74.6, 18, 5), ...[-1, 1].flatMap((side) => [...[[66, -52], [16, -52], [50, 40], [16, 176], [52, 176]].map(([y, z]) => pin(Math.min(y, 54), z, 3, 2, STEEL, side * 19)), box(0.9, 1.4, 236, [side * 19, 60, 66], HOLE, 0.2)]), ...knurled(82, -40, 9.6, 8, 18.4, PARK, 24), ...knurled(82, -40, 7.6, 7, -17.6, PARK, 20), box(20, 1, 1.4, [0, 74.8, 74], HOLE, 0.2), box(20, 1, 1.4, [0, 74.8, 152], HOLE, 0.2), rod(-78, -66, 50, 8, DARK), plate([[-64, 14], [-52, 2, 4], [74, 0, 2], [78, 14]], 30, PARK), grip(WALNUT, 0, 0, [[-6, -8, 22, 13], [12, -9, 20, 14.5], [36, -15, 21, 15.5], [64, -23, 21, 16], [90, -31, 23, 16], [98, -33, 21, 13]]), guard(2, 70, 2, 27, PARK, 13),
    loft([[190, 32, 24, 22], [202, 30, 27, 25], [330, 32, 24, 23], [396, 36, 19, 20], [406, 38, 16, 17]], WALNUT, 3), ...ridges(7, 246, 12, 47.5, 3, 34, HOLE, 6),
    barrel(196, 640, 58, 13, 9.4, PARK), rod(400, 540, 34, 9.6, PARK), plate([[518, 28], [548, 28], [546, 66], [522, 66]], 16, PARK), lathe([[634, 9.6], [640, 12], [690, 12], [692, 10.6]], PARK, { y: 58 }), bore(692, 58, 5), box(4, 26, 22, [0, 58, 668], HOLE, 1), ...winged(612, 66, 22, PARK), ...peep(-40, 74, 88, 11.6, PARK),
    ...[-1, 1].flatMap((side) => [strap([[640, 44], [560, 30], [440, 26], [384, 22]], 9, 6, PARK, side * 16), strap([[386, 22], [372, 20], [366, 26]], 7, 20, PARK, side * 16)]), pin(46, 636, 8, 40, PARK),
    plate([[80, 14], [80, -16, 2], [146, -16, 2], [148, 14]], 34, PARK), box(2, 16, 66, [-18.6, 54, 122], HOLE, 1.4), box(3, 5, 120, [18.4, 56, 90], HOLE, 0.6), pin(14, 40, 4, 40), pin(20, -46, 4, 40), ...sling(-290, -98), ...sling(380, 14), stamp('BROWNING  BAR\nCAL .30  M1918A2', 19, 36, 40, 7),
  ],
  action: [pin(56, 144, 4.4, 24, STEEL, 28), pin(56, 144, 6, 8, STEEL, 41)],
  bolt: [box(3, 13, 62, [-17.4, 54, 122], STEEL, 1)],
  mag: magazine(113, -2, 58, 128, 5, 24, PARK, 3), trigger: pull(16), fore: [0, 6, 272], muzzle: [58, 693], port: [-21, 56, 122], long: true, style: 'gas', sight: 88, stroke: 66, pull: ['L', 58, 56, 144],
})

const mg42 = (): Build => ({
  parts: [
    loft([[-90, 48, 18, 18], [-120, 40, 22, 19], [-180, 24, 30, 19], [-270, 12, 54, 21], [-332, 6, 64, 21]], BEECH, 3), loft(heel(-332, 6, 64, 21), BLUED), beam([[16, 76, 3], [22, 68, 3], [22, 24, 3], [-22, 24, 3], [-22, 68, 3], [-16, 76, 3]], -96, 196, PARK, 1.6),
    plate([[-90, 28], [-76, 12, 5], [-46, 4, 4], [70, 4, 3], [76, 28]], 28, PARK, { bevel: 2 }), pistolGrip(BEECH), guard(3, 70, 5, 28, PARK, 13),
    beam([[17, 74, 4], [21, 66, 3], [21, 30, 4], [14, 26, 3], [-14, 26, 3], [-21, 30, 4], [-21, 66, 3], [-17, 74, 4]], 194, 636, PARK, 1.4), ...[-1, 1].flatMap((side) => Array.from({ length: 7 }, (_, i) => [box(2.6, 11, 36, [side * 20.6, 60, 232 + i * 56], HOLE, 5), box(2.6, 9, 36, [side * 20.6, 40, 232 + i * 56], HOLE, 4)])).flat(), ...Array.from({ length: 7 }, (_, i) => box(17, 2.6, 34, [0, 73.4, 232 + i * 56], HOLE, 5)),
    lathe([[634, 21], [644, 20], [660, 13], [676, 13], [704, 18], [706, 16]], PARK, { y: 50 }), bore(706, 50, 10), ...around(8, 15.6, 50, (angle, x, y) => { const hole = box(5, 3, 13, [x, y, 684], HOLE, 1); hole.rotation.z = -angle; return hole }),
    ...[-1, 1].flatMap((side) => [strap([[600, 30], [500, 16], [390, 12], [310, 6]], 8, 9, PARK, side * 20), strap([[312, 6], [300, 0], [294, 10]], 6, 20, PARK, side * 20)]), box(38, 13, 18, [0, 22, 602], PARK, 2), ...hooded(586, 73, 36, PARK), ...aperture(196, 74, 30, PARK),
    ...sling(-300, -62), pin(18, -60, 4, 30), pin(18, 62, 4, 30), box(2, 16, 80, [-21, 34, 130], HOLE, 1), stamp('MG 42   cra  1944', 22, 40, -20, 8), ...rivets(30, 22.2, [-84, 30, 180], PARK), ...rivets(60, 22.2, [-84, -30, 182], PARK), ...[-1, 1].map((side) => box(1.6, 5, 104, [side * 22, 52, 0], PARK, 0.8)),
  ],
  lid: { pivot: [76, -74], parts: [bar([[13, 94, 5], [20, 86, 4], [20, 76, 1]], -84, 154, PARK, 1.6), ...ridges(4, 40, 24, 30, 2, 93.4, HOLE, 8), box(12, 6, 16, [0, 95, -58], PARK, 2), pin(82, 146, 4, 42, STEEL)] },
  action: [box(16, 10, 16, [-30, 52, 150], PARK, 3), pin(52, 150, 5, 18, STEEL, -42)],
  bolt: [box(3, 13, 60, [-20.6, 34, 130], STEEL, 1.4)],
  mag: [lathe([[62, 48], [66, 54], [146, 54], [150, 48]], PARK, { y: 6, x: 74 }), ...[84, 106, 128].map((z) => hoop(z, z + 4, 55.4, 53, PARK, 6, 74)), rod(148, 154, 6, 16, DARK, 74), hoop(60, 64, 26, 20, DARK, 6, 74), box(28, 10, 46, [36, 58, 106], DARK, 2), ...[0, 1, 2, 3].flatMap((i) => [...round(74, 124, 146, 73 - i * 1.5, 5.6, -8 + i * 13)])],
  trigger: pull(17), fore: [0, -2, 268], muzzle: [50, 707], port: [-23, 32, 130], long: true, style: 'gas', sight: 111, stroke: 74, pull: ['R', -56, 52, 146],
  held: [20, -48, 128, 60, 106],
})

const m60 = (): Build => ({
  parts: [
    loft([[-96, 44, 26, 20], [-130, 40, 32, 21], [-240, 24, 50, 21.5], [-326, 14, 62, 21]], POLYMER, 3.6), loft(heel(-326, 14, 62, 21, 14), HOLE), beam([[16, 72, 2], [22, 64, 3], [22, 24, 3], [-22, 24, 3], [-22, 64, 3], [-16, 72, 2]], -104, 192, PARK, 1.6), plate([[-60, 28], [-50, 8, 4], [70, 4, 3], [76, 28]], 28, PARK, { bevel: 2 }), pistolGrip(), guard(3, 72, 5, 29, PARK, 14),
    loft([[190, 34, 24, 24], [204, 32, 30, 29], [360, 34, 28, 27], [376, 38, 22, 22]], POLYMER, 3.4), ...ridges(8, 226, 17, 57.6, 24, 28, HOLE, 3), barrel(190, 700, 56, 13, 10, PARK), rod(376, 540, 34, 12, PARK), plate([[506, 26], [540, 26], [538, 64], [510, 64]], 17, PARK), lathe([[690, 11], [694, 13], [760, 13], [764, 10.6]], DARK, { y: 56 }), ...around(6, 12.4, 56, (angle, x, y) => { const slot = box(4, 3, 44, [x, y, 726], HOLE, 1); slot.rotation.z = -angle; return slot }), bore(764, 56, 6), ...winged(650, 64, 38, PARK),
    strap([[196, 72], [204, 106], [226, 118], [290, 118], [304, 112]], 9, 12, POLYMER), ...[-1, 1].flatMap((side) => [strap([[668, 40], [560, 24], [440, 14], [384, 8]], 8, 8, PARK, side * 19), box(14, 5, 24, [side * 19, 4, 382], PARK, 1.4)]), box(40, 13, 18, [0, 36, 666], PARK, 2), ...aperture(-86, 72, 30, PARK),
    box(2, 20, 80, [-21, 42, 128], HOLE, 1.4), pin(18, -44, 4, 30), pin(18, 64, 4, 30), box(4, 40, 92, [23, 20, 108], PARK, 1), stamp('MACHINE GUN 7.62-MM M60\nMAREMONT  SACO', 22, 46, -40, 7), ...rivets(30, 22.2, [-92, -70, 6, 30, 180], PARK), ...rivets(58, 22.2, [-92, 184], PARK),
  ],
  lid: { pivot: [74, -70], parts: [bar([[12, 96, 4], [20, 88, 4], [20, 73, 1]], -80, 168, PARK, 1.6), ...ridges(3, 60, 30, 24, 2, 95.4, HOLE, 14), pin(80, 160, 4, 42, STEEL)] },
  action: [box(18, 9, 15, [-31, 44, 160], PARK, 3)],
  bolt: [box(3, 16, 70, [-20.4, 42, 128], STEEL, 1.4)],
  mag: [box(66, 104, 118, [60, -34, 108], OLIVE, 6), box(70, 12, 122, [60, 14, 108], OLIVE, 3), box(34, 26, 3, [60, 2, 47.6], OLIVE, 1), pin(8, 46.4, 2, 36, STEEL, 60), ...[-1, 1].map((side) => box(2.4, 74, 92, [60 + side * 33.4, -38, 108], OLIVE, 1.1)), ...[-1, 1].map((side) => box(60, 5, 3, [60, -34 + side * 28, 168], OLIVE, 1)), stamp('100 CARTRIDGES\n7.62 MM NATO\nM80 BALL', 93, -36, 108, 13, 'rgba(230, 200, 90, 0.85)'), ...[0, 1, 2, 3, 4].flatMap((i) => { const [x, y] = [[-6, 70], [8, 69], [22, 66], [34, 56], [42, 43]][i]; return [...round(76, 128, 150, y, 5.6, x), box(5, 13, 12, [x, y, 100], DARK, 1)] })],
  trigger: pull(17), fore: [0, -2, 280], muzzle: [56, 765], port: [-23, 40, 128], long: true, style: 'gas', sight: 107, stroke: 74, pull: ['R', -56, 46, 156],
  held: [25, -86, 95, 20, 108],
})

const m79 = (): Build => ({
  parts: [
    loft([[4, 12, 22, 18], [-34, 4, 22, 18], [-75, -14, 23, 17], [-120, -28, 26, 17.5], [-180, -36, 38, 20], [-255, -44, 52, 22], [-320, -50, 62, 22]], WALNUT), loft(heel(-320, -50, 62, 22, 18), HOLE), plate([[-32, 44, 6], [-24, 14, 4], [-4, -4, 4], [76, -6, 3], [84, 14, 2], [24, 18, 1], [22, 66, 3], [-4, 68, 6]], 34, PARK, { bevel: 3 }), ...screws(6, 64, 6, 17), ...screws(16, 2, 3, 17), guard(-20, 48, -4, 28, PARK, 13), curved(16), strap([[-34, 58], [-14, 66], [6, 70]], 5, 10, DARK), ...sling(-274, -104), stamp('M79', 17, 40, 2, 8),
  ],
  pivot: [4, 66],
  action: [
    lathe([[24, 27], [30, 27], [90, 25.4], [372, 24.6], [378, 26], [388, 26], [389, 24]], PARK, { y: 44, sides: 40 }), hoop(387, 390, 25, 20.4, PARK, 44), bore(388.4, 44, 20.4), rod(23, 25, 44, 21, STAINLESS), rod(22.6, 23.4, 44, 5, BRASS), box(14, 22, 44, [0, 16, 48], PARK, 3),
    loft([[82, 20, 14, 20], [94, 16, 19, 25], [220, 18, 18, 25], [268, 22, 13, 21], [280, 24, 9, 16]], WALNUT, 2.8),
    plate([[206, 68], [246, 68], [246, 74, 1], [206, 74, 1]], 22, DARK), plate([[210, 72], [216, 72], [214, 126, 2], [208, 126, 2]], 24, DARK), box(14, 30, 8, [0, 100, 212], HOLE, 2), post(376, 68, 22, DARK),
  ],
  fore: [0, -8, 172], muzzle: [44, 391], port: [0, 46, 12], long: true, style: 'break', sight: 92,
  poses: { breech: { at: [44, 60, -14], along: [-0.45, -0.2, 0.9], across: [0, 1, 0.1], rides: 'action' }, barrel: { at: [8, -22, 172], along: [-0.55, 0.15, 0.85], across: [0.85, 0, 0.5], rides: 'action' } },
})

export const grenade = (y = 0, z = 0) => [rod(z - 24, z + 20, y, 20, STAINLESS), hoop(z - 26, z - 22, 21.4, 14, STAINLESS, y), lathe([[z + 20, 19.6], [z + 34, 19.6], [z + 46, 15], [z + 54, 6], [z + 56, 2]], BRASS, { y })]
export const warhead = (y = 0, z = 0) => [
  lathe([[z - 210, 12], [z - 206, 17], [z - 60, 17], [z - 44, 20], [z - 20, 20], [z - 8, 13], [z + 10, 17], [z + 40, 41], [z + 66, 42.4], [z + 92, 40], [z + 196, 12], [z + 206, 11], [z + 210, 9], [z + 226, 7], [z + 228, 3]], GREEN, { y, sides: 40 }),
  hoop(z + 60, z + 72, 43, 41, DARK, y), hoop(z + 194, z + 206, 13, 10, DARK, y), ...around(6, 20.4, y, (angle, x, up) => { const vent = box(5, 2, 9, [x, up, z - 32], HOLE, 0.8); vent.rotation.z = -angle; return vent }), stamp('ПГ-7В', 33, y + 14, z + 90, 9),
]
export const rocket = (y = 0, z = 0) => [
  lathe([[z - 180, 15], [z - 176, 18], [z - 20, 18], [z - 10, 27], [z + 70, 28], [z + 110, 25], [z + 150, 16], [z + 176, 6], [z + 180, 2]], OLIVE, { y, sides: 32 }), hoop(z + 62, z + 72, 28.6, 26, RED, y), ...around(6, 23, y, (angle, x, up) => { const fin = plate([[z - 236, -7, 2], [z - 176, -7, 2], [z - 184, 7, 2], [z - 236, 7, 2]], 1.6, OLIVE, { bevel: 0.3 }); fin.position.set(x / 1000, up / 1000, 0); fin.rotation.z = -angle; return fin }), hoop(z - 238, z - 212, 29, 27.4, OLIVE, y), rod(z - 232, z - 178, y, 14, DARK),
]

const rpg7 = (): Build => ({
  parts: [
    lathe([[-452, 48], [-446, 49], [-420, 34], [-396, 23], [-300, 23], [-290, 26], [-250, 30], [-60, 30], [-40, 24], [352, 23], [354, 25], [372, 25], [374, 23]], DARK, { y: 84, sides: 40 }), bore(374, 84, 20), hoop(-456, -444, 49, 42, DARK, 84), shaped(new THREE.CircleGeometry(0.042, 32).rotateY(Math.PI).translate(0, 0.084, -0.4525), HOLE),
    ...[-1, 1].map((side) => beam(Array.from({ length: 9 }, (_, i) => { const a = -1.2 + (i / 8) * 2.4; return [side * Math.cos(a) * 34, 84 + Math.sin(a) * 34] as [number, number] }).concat(Array.from({ length: 9 }, (_, i) => { const a = 1.2 - (i / 8) * 2.4; return [side * Math.cos(a) * 27, 84 + Math.sin(a) * 27] as [number, number] })), -222, -58, BEECH, 1)), ...[-228, -58].map((z) => hoop(z, z + 9, 35, 29, DARK, 84)),
    plate([[-36, 62], [-34, 14, 4], [-20, 6, 4], [70, 6, 3], [80, 16, 4], [84, 62]], 24, DARK, { bevel: 1.6 }), grip(BEECH, 0, 0, [[-6, -8, 22, 13], [12, -9, 20, 14.5], [36, -15, 20, 15.5], [64, -24, 20, 16], [92, -33, 22, 16], [100, -35, 20, 13]]), guard(3, 66, 7, 27, DARK, 11),
    grip(BEECH, 0, 0, [[-60, 148, 12, 12], [-40, 148, 16, 15], [0, 146, 17, 16], [48, 142, 18, 16.5], [58, 141, 16, 14]]), hoop(136, 160, 27, 22, DARK, 84),
    plate([[60, 104], [92, 104], [90, 122, 2], [64, 122, 2]], 16, DARK, { x: 14 }), post(328, 106, 34, DARK), plate([[118, 106], [130, 106], [128, 146, 2], [120, 146, 2]], 15, DARK), box(6, 6, 13, [0, 138, 124], HOLE, 0.6),
    rod(20, 116, 112, 13, DARK, 38), rod(12, 24, 112, 15, HOLE, 38), rod(112, 124, 112, 15, DARK, 38), box(24, 36, 46, [38, 104, 66], DARK, 5), box(24, 12, 34, [22, 96, 66], DARK, 2), stamp('РПГ-7В  1968', 24, 84, 236, 8),
  ],
  mag: warhead(84, 420),
  trigger: pull(17), hammer: { pivot: [24, -30], parts: [plate([[-36, 18, 2], [-26, 18, 2], [-28, 40, 2], [-38, 46, 2], [-48, 46, 2], [-46, 40, 2]], 8, STEEL)] },
  fore: [0, 2, 146], upright: true, muzzle: [84, 376], port: [0, 84, 380], long: true, style: 'tube', sight: 140, butt: 230, tilt: 1,
  poses: { mag: { at: [52, 84, 470], along: [-0.7, 0, -0.7], across: [0, 1, 0] }, pulled: { at: [60, 60, 800], along: [-0.7, 0, -0.7], across: [0, 1, 0] } },
})

const bazooka = (): Build => ({
  parts: [
    lathe([[-690, 36], [-688, 38], [-672, 38], [-670, 34.6], [600, 34.6], [602, 36], [616, 36], [618, 34]], OLIVE, { y: 88, sides: 40 }), hoop(612, 620, 36, 30, OLIVE, 88), bore(618.4, 88, 30), shaped(new THREE.CircleGeometry(0.03, 32).rotateY(Math.PI).translate(0, 0.088, -0.6905), HOLE),
    coil(-620, -420, 88, 35.4, 22, 1.7, DARK), hoop(-420, -408, 37.4, 34, OLIVE, 88), hoop(596, 600, 78, 34, OLIVE, 88), ...around(12, 56, 88, (angle, x, y) => { const spoke = box(1.6, 42, 1.6, [x, y, 603], DARK, 0.4); spoke.rotation.z = -angle; return spoke }), ...[46, 60, 76].map((radius) => hoop(601, 604, radius + 1.2, radius, DARK, 88)),
    plate([[-250, 56], [-256, -14, 8], [-232, -50, 12], [-196, -50, 8], [-196, 10, 14], [-150, 22, 6], [-60, 26, 6], [-46, 56]], 24, WALNUT, { bevel: 4 }), ...[-246, -64].map((z) => hoop(z, z + 13, 37.6, 34, OLIVE, 88)),
    plate([[-42, 58], [-38, 10, 5], [66, 8, 4], [70, 58]], 22, OLIVE, { bevel: 2 }), grip(WALNUT, 0, 0, [[-6, -8, 21, 13], [12, -9, 20, 14.5], [36, -14, 20, 15.5], [66, -21, 20, 16], [92, -28, 22, 16], [100, -30, 20, 13]]), guard(3, 64, 9, 27, OLIVE, 11),
    grip(WALNUT, 0, 0, [[-54, 176, 12, 11], [-40, 176, 15, 14], [0, 174, 16, 15.5], [46, 171, 17, 16], [56, 170, 15, 13]]), ...[-44, 170].map((z) => hoop(z, z + 13, 37.6, 34, OLIVE, 88)),
    plate([[74, 118], [92, 118], [90, 170, 2], [78, 170, 2]], 4, DARK, { x: 34 }), hoop(80, 86, 9, 6, DARK, 172, 34), plate([[420, 118], [436, 118], [434, 176, 1], [424, 176, 1]], 4, DARK, { x: 34 }), box(12, 3, 3, [34, 150, 428], DARK, 0.5), box(12, 3, 3, [34, 164, 428], DARK, 0.5),
    box(20, 16, 70, [0, 126, -300], OLIVE, 4), box(20, 10, 30, [0, 126, -650], DARK, 2), stamp('LAUNCHER, ROCKET, A.T.\nM1A1  2.36 INCH', 34.6, 92, 300, 12, 'rgba(225, 205, 130, 0.75)'), stamp('DO NOT FIRE IN TEMP.\nBELOW 0 F.', 34.6, 88, -340, 8, 'rgba(225, 205, 130, 0.6)'),
  ],
  mag: rocket(88, -480),
  trigger: pull(18), fore: [0, 2, 174], upright: true, muzzle: [88, 621], port: [0, 88, -690], long: true, style: 'tube', sight: 172, butt: 230, tilt: -1, eye: 34,
  poses: { mag: { at: [44, 88, -560], along: [-0.5, 0, 0.86], across: [0.1, 1, 0] }, pulled: { at: [50, 80, -740], along: [-0.5, 0, 0.86], across: [0.1, 1, 0] } },
})

export const HEAVIES = { coach, trench, aa12, bar1918, mg42, m60, m79, rpg7, bazooka }
