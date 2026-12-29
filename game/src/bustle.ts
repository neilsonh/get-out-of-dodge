import * as THREE from 'three'
import { addConvoy, BAR, DESIGNED, PAINTS, POLICE } from './cars'
import { CAR, WALL, type Field } from './field'
import { toughness, type Car } from './fleet'
import { rammed, stage } from './garage/dents'
import { Locals, type Local, type LocalAct, type LocalSight } from './locals'
import { riding } from './garage/riders'
import type { Person } from './person'
import type { Walls } from './player'
import type { Network } from './routes'
import type { Stop } from './strolls'
import type { Ground, Point } from './town'
import { apart, battered, ROAD, Traffic, type Bystander, type Mover, type Scene as TrafficScene, type Sight } from './traffic'

const [BODY, HIT] = [0.45, 3.5]
const SOLID = 60
const [AROUND, SIDE] = [0.2, 9]
const SETTLE = 9
const [WIDE, DEEP, THROWN] = [4, 8, 13]
const [BAIL, TOWED] = [1.6, 45]
const RETIRED = 12
const AGAIN = 0.7
const SHUNT = 0.5
const [RIDERS, PARTNERS, TALL] = [6, 2, 0.5]
const CIVIL = DESIGNED.map((size, design) => ({ ...size, design })).filter(({ design }) => design !== POLICE)
const [BLINK, BRIGHT] = [5.5, 150]

export interface Setting {
  x: number
  z: number
  calm: boolean
  driven: { car: Car; x: number; z: number; angle: number; speed: number } | null
  cops: Point[]
  camera: THREE.Camera
  mates?: Point[]
  rivals?: Pick<Mover, 'x' | 'z' | 'angle' | 'long' | 'half'>[]
  prey?: TrafficScene['prey']
}

export type StreetAct =
  | { act: 'local'; who: number; life: number; fall: LocalAct }
  | { act: 'scare'; x: number; z: number; reach: number }
  | { act: 'harm'; mover: number; much: number }
  | { act: 'slow'; mover: number; speed: number }
  | { act: 'butt'; mover: number }

export interface StreetNews {
  time: number
  movers: Sight[]
  locals: LocalSight[]
}

const NUDGE = 0.4

function lamps(scene: THREE.Scene, room: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const pen = canvas.getContext('2d')!
  const soft = pen.createRadialGradient(32, 32, 0, 32, 32, 32)
  soft.addColorStop(0, 'rgba(255,255,255,1)')
  soft.addColorStop(0.18, 'rgba(255,255,255,0.75)')
  soft.addColorStop(1, 'rgba(255,255,255,0)')
  pen.fillStyle = soft
  pen.fillRect(0, 0, 64, 64)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(room * 12), 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(room * 12), 3))
  geometry.setAttribute('facing', new THREE.BufferAttribute(new Float32Array(room * 12), 3))
  const material = new THREE.PointsMaterial({ size: 0.6, map: new THREE.CanvasTexture(canvas), vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 facing;\nvoid main() {')
      .replace('#include <project_vertex>', `#include <project_vertex>
      if (dot(facing, facing) > 0.1) vColor *= smoothstep(-0.4, 0.4, dot(facing, normalize(cameraPosition - transformed)));
      vec4 closer = projectionMatrix * vec4(mvPosition.xyz * max(0.3, 1.0 - ${NUDGE} / max(length(mvPosition.xyz), 0.001)), 1.0);
      gl_Position.z = closer.z / closer.w * gl_Position.w;`)
  }
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  scene.add(points)
  return points
}

function beams(scene: THREE.Scene, room: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const pen = canvas.getContext('2d')!
  for (const x of [22, 42]) {
    pen.save()
    pen.translate(x, 92)
    pen.scale(0.42, 1)
    const soft = pen.createRadialGradient(0, 0, 0, 0, -18, 62)
    soft.addColorStop(0, 'rgba(255,240,208,0.5)')
    soft.addColorStop(0.5, 'rgba(255,240,208,0.16)')
    soft.addColorStop(1, 'rgba(255,240,208,0)')
    pen.fillStyle = soft
    pen.fillRect(-150, -92, 300, 128)
    pen.restore()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.BufferGeometry()
  const each = (WIDE + 1) * (DEEP + 1)
  const uvs = Array.from({ length: room }, () => Array.from({ length: each }, (_, i) => [(i % (WIDE + 1)) / WIDE, Math.floor(i / (WIDE + 1)) / DEEP]).flat()).flat()
  const faces = Array.from({ length: room }, (_, k) =>
    Array.from({ length: WIDE * DEEP }, (_, i) => {
      const at = k * each + Math.floor(i / WIDE) * (WIDE + 1) + (i % WIDE)
      return [at, at + WIDE + 1, at + 1, at + 1, at + WIDE + 1, at + WIDE + 2]
    }).flat(),
  ).flat()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(room * each * 3), 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(faces)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }))
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}

export class Bustle {
  readonly traffic: Traffic
  readonly locals: Locals
  night = false
  private convoy: ReturnType<typeof addConvoy>
  private lights: THREE.Points
  private beams: THREE.Mesh
  private alarm = 0
  private look = new THREE.Vector3()
  private left: Car[] = []
  beacons: Car[] = []
  private hidden: (x: number, z: number) => boolean = () => true
  private clock = 0
  private pace = 0
  private hit = 0
  onBail: (mover: Mover) => Car | null = () => null
  private far: ((act: StreetAct) => void) | null = null
  onTow: (car: Car) => void = () => undefined

  constructor(private scene: THREE.Scene, net: Network, stops: Stop[], people: Person[], officers: Person[], shops: { door: Point }[], private ground: Ground, private field: Field, private walls: Walls, highway = false) {
    this.traffic = highway ? new Traffic(net, CIVIL, PAINTS, Math.random, ROAD) : new Traffic(net, CIVIL, PAINTS)
    this.locals = new Locals(people, stops, shops, ground, field, walls)
    for (const { body } of people) scene.add(body)
    this.traffic.sizes = (design) => ({ long: (DESIGNED[design] ?? DESIGNED[0]).long, half: (DESIGNED[design] ?? DESIGNED[0]).half })
    this.convoy = addConvoy(this.scene, { civil: people.slice(0, RIDERS).map((person) => riding(person)), police: officers.slice(0, PARTNERS).map((person) => riding(person, TALL)) })
    this.lights = lamps(scene, 32)
    this.beams = beams(scene, 32)
  }

  follow(far: (act: StreetAct) => void) {
    this.far = far
    this.traffic.clear()
    this.locals.people.forEach((local, who) => {
      if (local.active) local.leave()
      local.far = (fall) => far({ act: 'local', who, life: local.life, fall })
    })
  }

  told(): StreetNews {
    return { time: Math.round(this.traffic.time * 100) / 100, movers: this.traffic.told(), locals: this.locals.told() }
  }

  mirror({ time, movers, locals }: StreetNews, sent: number, now: number) {
    this.traffic.mirror(movers, time, sent, now)
    this.locals.mirror(locals, sent, now)
  }

  asked(act: StreetAct) {
    if (act.act === 'scare') return void this.scare(act.x, act.z, act.reach)
    if (act.act === 'local') {
      const local = this.locals.people[act.who]
      if (!local?.active || local.life !== act.life) return
      return act.fall.act === 'drop' ? local.drop({ x: act.fall.push[0], z: act.fall.push[1] }) : local.act(act.fall)
    }
    const mover = this.traffic.movers.find(({ id }) => id === act.mover)
    if (!mover) return
    if (act.act === 'butt') return this.butt(mover)
    if (act.act === 'harm') mover.harm = (mover.harm ?? 0) + act.much
    else mover.speed = Math.max(0, act.speed)
  }

  harm(mover: Mover, much: number) {
    mover.harm = (mover.harm ?? 0) + much
    this.far?.({ act: 'harm', mover: mover.id, much })
  }

  onButt: (mover: Mover) => void = () => undefined

  butt(mover: Mover) {
    if (this.far) return this.far({ act: 'butt', mover: mover.id })
    if (mover.chase) this.onButt(mover)
  }

  slow(mover: Mover, speed: number) {
    mover.speed = Math.max(0, speed)
    this.far?.({ act: 'slow', mover: mover.id, speed: mover.speed })
  }

  dispatch(x: number, z: number, crew: number, toward: Point | null = null) {
    return this.traffic.dispatch(POLICE, '#eceae4', DESIGNED[POLICE], crew, { x, z, walkers: [], driven: null, blocked: this.blocked, hidden: this.hidden }, toward) !== null
  }

  retire(x: number, z: number, mine: Car | null) {
    const old = this.beacons.find((car) => car === mine || (Math.hypot(car.x - x, car.z - z) > RETIRED && this.hidden(car.x, car.z)))
    if (old) this.clear(old)
    return old !== undefined
  }

  private clear(car: Car) {
    this.onTow(car)
    this.left = this.left.filter((other) => other !== car)
    if (this.beacons.includes(car)) this.beacons.splice(this.beacons.indexOf(car), 1)
  }

  halt(mover: Mover) {
    this.traffic.remove(mover)
    this.walls.moving = this.walls.moving.filter(({ x, z }) => x !== mover.x || z !== mover.z)
    const car = this.onBail(mover)
    if (!car) return null
    this.left.push(car)
    this.beacons.push(car)
    return car
  }

  private blocked = (x: number, z: number) => this.field.solid(x, z, WALL | CAR)

  fill(x: number, z: number) {
    this.traffic.fill({ x, z, walkers: [], driven: null, blocked: this.blocked, hidden: () => true })
    this.locals.fill(x, z)
    this.draw(x, z)
  }

  scare(x: number, z: number, reach: number) {
    this.alarm = Math.max(this.alarm, SETTLE)
    this.far?.({ act: 'scare', x, z, reach })
    return this.locals.scare(x, z, reach)
  }

  update(delta: number, { x, z, calm, driven, cops, camera, mates = [], rivals = [], prey }: Setting) {
    if (!delta) return
    this.alarm = Math.max(0, this.alarm - delta)
    this.traffic.calm = calm && !this.alarm
    this.locals.calm = calm
    camera.getWorldDirection(this.look)
    const flat = Math.hypot(this.look.x, this.look.z) || 1
    this.clock += delta
    this.pace = Math.abs(driven?.speed ?? 0)
    const hidden = (this.hidden = (px: number, pz: number) => {
      if (mates.some(([mx, mz]) => this.field.clear(mx, mz, px, pz))) return false
      const [dx, dz] = [px - camera.position.x, pz - camera.position.z]
      return (dx * this.look.x + dz * this.look.z) / (flat * (Math.hypot(dx, dz) || 1)) < AROUND || !this.field.clear(camera.position.x, camera.position.z, px, pz)
    })
    const walkers: Bystander[] = this.locals.people.filter(({ standing }) => standing).map(({ position }) => ({ x: position.x, z: position.z, wide: 0.45 }))
    for (const [cx, cz] of cops) walkers.push({ x: cx, z: cz, wide: 0.5 })
    if (!driven) walkers.push({ x, z, wide: 0.7 })
    for (const [mx, mz] of mates) walkers.push({ x: mx, z: mz, wide: 0.7 })
    if (this.far) this.traffic.shadow(delta, performance.now())
    else this.traffic.update(delta, { x, z, others: mates, rivals, prey, walkers, driven: driven && { x: driven.x, z: driven.z, angle: driven.angle, long: driven.car.long, half: driven.car.half, speed: driven.speed }, blocked: this.blocked, hidden })
    if (this.far) this.locals.calm = calm
    else if (!calm) {
      for (const mover of this.traffic.movers.filter(({ still, chase }) => still > BAIL && !chase)) {
        this.pull(mover)
        const car = this.onBail(mover)
        if (car) this.left.push(car)
      }
    } else {
      for (const car of [...this.left]) if (Math.hypot(car.x - x, car.z - z) > TOWED && hidden(car.x, car.z)) this.clear(car)
    }
    this.walls.moving = [...this.traffic.movers, ...rivals].filter((mover) => Math.hypot(mover.x - x, mover.z - z) < SOLID).map((mover) => ({ x: mover.x, z: mover.z, reach: mover.long / 2 + 1.5, points: this.corners(mover) }))
    this.locals.others = mates
    if (this.far) this.locals.shadow(delta, performance.now())
    else this.locals.update(delta, x, z, hidden)
    this.draw(x, z)
  }

  private corners({ x, z, angle, long, half }: Pick<Mover, 'x' | 'z' | 'angle' | 'long' | 'half'>): Point[] {
    const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
    return ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([s, t]): Point => [x + (fx * s * long) / 2 + fz * t * half, z + (fz * s * long) / 2 - fx * t * half])
  }

  private draw(x: number, z: number) {
    const spots = this.lights.geometry.getAttribute('position') as THREE.BufferAttribute
    const colors = this.lights.geometry.getAttribute('color') as THREE.BufferAttribute
    const facing = this.lights.geometry.getAttribute('facing') as THREE.BufferAttribute
    let count = 0
    const matrix = new THREE.Matrix4()
    const lamp = new THREE.Vector3()
    const turn = new THREE.Euler(0, 0, 0, 'YXZ')
    const flash = (at: THREE.Matrix4) => {
      const beat = Math.floor(this.clock * BLINK)
      for (const side of [1, -1]) {
        const lit = (beat + Number(side < 0)) % 2 === 0
        if (!lit) continue
        for (const across of [0.2, 0.46]) {
          lamp.set(side * across, DESIGNED[POLICE].bar, BAR[1]).applyMatrix4(at)
          spots.setXYZ(count, lamp.x, lamp.y, lamp.z)
          facing.setXYZ(count, 0, 0, 0)
          if (side > 0) colors.setXYZ(count, 1.6, 0.1, 0.08)
          else colors.setXYZ(count, 0.12, 0.25, 1.8)
          count++
        }
      }
    }
    for (const { body } of this.beacons) {
      if (!body || Math.hypot(body.position.x - x, body.position.z - z) > BRIGHT) continue
      body.updateMatrix()
      flash(body.matrix)
    }
    this.convoy(
      this.traffic.movers.map((mover) => {
        const [fx, fz] = [Math.sin(mover.angle), Math.cos(mover.angle)]
        const at = (along: number, across: number) => this.ground.at(mover.x + fx * along + fz * across, mover.z + fz * along - fx * across)
        const [front, back, left, right] = [at(1.4, 0), at(-1.4, 0), at(0, mover.half), at(0, -mover.half)]
        turn.set(-Math.atan2(front - back, 2.8), mover.angle, Math.atan2(left - right, mover.half * 2))
        matrix.makeRotationFromEuler(turn).setPosition(mover.x, (front + back) / 2 + 0.11, mover.z)
        for (const side of [-1, 1]) {
          for (const end of [1, -1]) {
            const shown = end > 0 ? (this.night ? 1.4 : 0) : mover.braking ? 0.9 : this.night ? 0.35 : 0
            if (!shown) continue
            const [across, high, along] = DESIGNED[mover.design][end > 0 ? 'nose' : 'tail']
            lamp.set(side * across, high, along).applyMatrix4(matrix)
            spots.setXYZ(count, lamp.x, lamp.y, lamp.z)
            facing.setXYZ(count, fx * end, 0, fz * end)
            if (end > 0) colors.setXYZ(count, shown, shown * 0.93, shown * 0.78)
            else colors.setXYZ(count, shown, shown * 0.08, shown * 0.05)
            count++
          }
        }
        if (mover.chase) flash(matrix)
        return { design: mover.design, color: mover.color, matrix: matrix.clone(), away: Math.hypot(mover.x - x, mover.z - z), far: mover.far, who: mover.id, hurt: stage(1 - battered(mover) / toughness(mover.design)) }
      }),
      x,
      z,
    )
    this.lights.geometry.setDrawRange(0, count)
    this.beams.visible = this.night && this.traffic.movers.length > 0
    if (this.beams.visible) {
      const places = this.beams.geometry.getAttribute('position') as THREE.BufferAttribute
      let k = 0
      for (const mover of this.traffic.movers) {
        const [fx, fz] = [Math.sin(mover.angle), Math.cos(mover.angle)]
        for (let row = 0; row <= DEEP; row++) {
          for (let column = 0; column <= WIDE; column++) {
            const [ahead, aside] = [mover.long / 2 - 0.4 + (row / DEEP) * THROWN, (0.5 - column / WIDE) * 6]
            const [px, pz] = [mover.x + fx * ahead + fz * aside, mover.z + fz * ahead - fx * aside]
            places.setXYZ(k++, px, this.ground.at(px, pz) + 0.14, pz)
          }
        }
      }
      this.beams.geometry.setDrawRange(0, this.traffic.movers.length * WIDE * DEEP * 6)
      places.needsUpdate = true
    }
    spots.needsUpdate = colors.needsUpdate = facing.needsUpdate = true
  }

  shove(position: THREE.Vector3) {
    let struck: { speed: number; from: THREE.Vector3 } | null = null
    for (const mover of this.traffic.movers) {
      if (Math.hypot(mover.x - position.x, mover.z - position.z) > mover.long || apart(mover, position.x, position.z) >= BODY) continue
      const [fx, fz] = [Math.sin(mover.angle), Math.cos(mover.angle)]
      const [dx, dz] = [position.x - mover.x, position.z - mover.z]
      const [ahead, aside] = [dx * fx + dz * fz, dx * fz - dz * fx]
      const [past, out] = [mover.long / 2 + BODY - Math.abs(ahead), mover.half + BODY - Math.abs(aside)]
      if (mover.speed > HIT && ahead > mover.long * 0.25) struck = { speed: mover.speed, from: new THREE.Vector3(mover.x, position.y, mover.z) }
      const [sx, sz] = past < out ? [fx * Math.sign(ahead) * past, fz * Math.sign(ahead) * past] : [fz * Math.sign(aside || 1) * out, -fx * Math.sign(aside || 1) * out]
      if (this.field.solid(position.x + sx, position.z + sz, WALL)) continue
      position.x += sx
      position.z += sz
      if (struck) this.slow(mover, mover.speed * 0.3)
    }
    return struck
  }

  nudge(x: number, z: number, angle: number, hard: number) {
    const mover = this.traffic.nearest(x, z, 1.5)
    if (!mover) return
    this.slow(mover, mover.speed + hard * SHUNT * Math.cos(mover.angle - angle))
    if (mover.chase || this.clock < this.hit) return
    this.hit = this.clock + AGAIN
    this.harm(mover, rammed(hard))
  }

  bump(x: number, z: number) {
    const mover = this.traffic.nearest(x, z, 1.5)
    if (!mover) return
    this.slow(mover, 0)
    if (mover.chase || this.clock < this.hit) return
    this.hit = this.clock + AGAIN
    this.harm(mover, rammed(this.pace))
  }

  stopped(x: number, z: number, reach: number) {
    const mover = this.traffic.nearest(x, z, reach)
    return mover && !mover.chase && mover.speed < 2.5 ? mover : null
  }

  pull(mover: Mover) {
    this.traffic.remove(mover)
    const [fx, fz] = [Math.sin(mover.angle), Math.cos(mover.angle)]
    this.locals.eject(mover.x + fz * (mover.half + 0.7), mover.z - fx * (mover.half + 0.7))
    this.walls.moving = this.walls.moving.filter(({ x, z }) => x !== mover.x || z !== mover.z)
    this.draw(mover.x, mover.z)
  }

  along(from: THREE.Vector3, ray: THREE.Vector3, past: number, stop: number): { local: Local | null; away: number } {
    const flat = Math.hypot(ray.x, ray.z) || 0.001
    let found: { local: Local | null; away: number } = { local: null, away: stop }
    for (const local of this.locals.people) {
      if (!local.standing) continue
      const { x, y, z } = local.position
      const t = ((x - from.x) * ray.x + (z - from.z) * ray.z) / (flat * flat)
      if (t < past || t > found.away || Math.hypot(from.x + ray.x * t - x, from.z + ray.z * t - z) > 0.36) continue
      const high = from.y + ray.y * t - y
      if (high > 0 && high < 1.85) found = { local, away: t }
    }
    for (const mover of this.traffic.movers) {
      const middle = ((mover.x - from.x) * ray.x + (mover.z - from.z) * ray.z) / (flat * flat)
      const low = this.ground.at(mover.x, mover.z)
      for (let t = Math.max(past, middle - SIDE / 2); t < Math.min(found.away, middle + SIDE / 2); t += 0.2) {
        const high = from.y + ray.y * t - low
        const [x, z] = [from.x + ray.x * t, from.z + ray.z * t]
        const cabin = Math.abs((x - mover.x) * Math.sin(mover.angle) + (z - mover.z) * Math.cos(mover.angle)) < mover.long * 0.27
        if (high < 0.15 || high > (cabin ? 1.5 : 1.05) || apart(mover, x, z) > 0) continue
        found = { local: null, away: t }
        break
      }
    }
    return found
  }
}
