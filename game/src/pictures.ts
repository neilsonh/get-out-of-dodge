import * as THREE from 'three'
import { portrait } from './arsenal/forge'
import { FITTINGS, type Part } from './fittings'
import type { Good, Gun } from './goods'
import { modelGun } from './guns'
import { icon, type Icon } from './icons'
import { kindOf } from './parts'

const [WIDE, TALL] = [116, 38]
const LARGE = [132, 44] as const
const SHARP = 2
const LIGHT = new THREE.Vector3(0.55, 0.8, 0.25).normalize()

const profiles = new Map<Gun, string>()

function trace(gun: Gun) {
  const body = modelGun(gun).body.clone()
  body.visible = true
  body.scale.setScalar(1)
  body.position.set(0, 0, 0)
  body.rotation.set(0, 0, 0)
  body.updateMatrixWorld(true)
  const faces: { flat: number[]; near: number; shade: number }[] = []
  const reach = new THREE.Box2()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const [one, two] = [new THREE.Vector3(), new THREE.Vector3()]
  body.traverseVisible((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const { index, attributes: { position } } = node.geometry as THREE.BufferGeometry
    const count = index?.count ?? position.count
    for (let i = 0; i + 2 < count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(node.matrixWorld))
      const normal = one.subVectors(corners[1], corners[0]).cross(two.subVectors(corners[2], corners[0]))
      if (normal.x <= 0) continue
      const shade = Math.max(0, normal.normalize().dot(LIGHT))
      for (const { z, y } of corners) reach.expandByPoint(new THREE.Vector2(-z, -y))
      faces.push({ flat: corners.flatMap(({ z, y }) => [-z, -y]), near: (corners[0].x + corners[1].x + corners[2].x) / 3, shade })
    }
  })
  const canvas = document.createElement('canvas')
  canvas.width = WIDE * SHARP
  canvas.height = TALL * SHARP
  const pen = canvas.getContext('2d')!
  const size = reach.getSize(new THREE.Vector2())
  const middle = reach.getCenter(new THREE.Vector2())
  const [long, tall] = size.y > size.x ? [size.y, size.x] : [size.x, size.y]
  const scale = Math.min((canvas.width - 6) / long, (canvas.height - 6) / tall)
  pen.translate(canvas.width / 2, canvas.height / 2)
  if (size.y > size.x) pen.rotate(Math.PI / 2)
  pen.lineWidth = 0.8
  for (const { flat: [ax, ay, bx, by, cx, cy], shade } of faces.sort((a, b) => a.near - b.near)) {
    const tone = Math.round(120 + shade * 130)
    pen.fillStyle = pen.strokeStyle = `rgb(${tone}, ${tone - 2}, ${tone - 8})`
    pen.beginPath()
    pen.moveTo((ax - middle.x) * scale, (ay - middle.y) * scale)
    pen.lineTo((bx - middle.x) * scale, (by - middle.y) * scale)
    pen.lineTo((cx - middle.x) * scale, (cy - middle.y) * scale)
    pen.closePath()
    pen.fill()
    pen.stroke()
  }
  return canvas.toDataURL()
}

function framed(source: string, [wide, tall]: readonly [number, number]) {
  const image = new Image(wide, tall)
  image.src = source
  image.alt = ''
  image.className = 'shot'
  return image
}

export function profile(gun: Gun, size: readonly [number, number] = [WIDE, TALL]) {
  if (!profiles.has(gun)) profiles.set(gun, portrait(gun) ?? trace(gun))
  return framed(profiles.get(gun)!, size)
}

export const pieced = (part: Part, gun: Gun | undefined, size: readonly [number, number]) => framed(portrait(FITTINGS[gun ?? kindOf(part)]![part]!.piece), size)

const SHOWN: Record<string, string> = {
  'Light trigger': 'gear-trigger', 'Speed loader': 'python-quick', 'Running shoes': 'gear-shoes', 'Big pack': 'gear-pack', 'Gas can': 'gear-can', Lumber: 'gear-lumber',
  'Old door': 'gear-door', 'Table and shelves': 'gear-table', 'Body armor': 'gear-armor', 'First aid kit': 'gear-aid',
  Bat: 'melee-bat', Crowbar: 'melee-crowbar',
}

const shape = (good: Good): Icon =>
  good.icon ?? good.thrown ?? good.perk ?? good.melee ?? (good.tune ? 'tools' : good.revive ? 'revive' : good.boards ? 'boards' : good.disguise ? 'clothes' : good.heal ? 'meals' : 'buy')

const framedOr = (source: string | undefined, good: Good) => (source ? framed(source, LARGE) : icon(shape(good)))

export function picture(good: Good) {
  const gun = good.gun ?? good.sold
  return good.part ? pieced(good.part, good.on, LARGE) : gun ? profile(gun, LARGE) : framedOr(portrait(good.thrown ?? SHOWN[good.label] ?? good.melee ?? ''), good)
}
