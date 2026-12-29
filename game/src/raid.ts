import * as THREE from 'three'
import type { Point } from './town'

const [WARN, SPEED, HIGH, FAR, GAP, FALL] = [2.4, 230, 75, 620, 6.5, 0.8]
export const BOMBS = 8

export function line(mark: Point, from: Point, solid: (x: number, z: number) => boolean) {
  const facing = Math.atan2(mark[0] - from[0], mark[1] - from[1])
  const along = (turn: number) => Array.from({ length: BOMBS }, (_, i): Point => [mark[0] + Math.sin(turn) * i * GAP, mark[1] + Math.cos(turn) * i * GAP])
  const turns = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map((step) => facing + step * 0.17)
  const open = (turn: number) => along(turn).filter(([x, z]) => !solid(x, z)).length
  const turn = turns.reduce((best, next) => (open(next) > open(best) ? next : best))
  return { turn, spots: along(turn).filter(([x, z], i) => !i || !solid(x, z)) }
}

function jet() {
  const paint = new THREE.MeshStandardMaterial({ color: '#59616a', roughness: 0.55, metalness: 0.35 })
  const fire = new THREE.MeshBasicMaterial({ color: '#ffb469' })
  const body = new THREE.Group()
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material = paint) => body.add(new THREE.Mesh(geometry, material))
  add(new THREE.LatheGeometry([[0, 9], [0.5, 7.2], [0.95, 4], [1.15, 0], [1.1, -5], [0.8, -7.6], [0, -7.6]].map(([x, y]) => new THREE.Vector2(x, y)), 14).rotateX(Math.PI / 2))
  add(new THREE.SphereGeometry(0.75, 12, 8).scale(0.8, 0.8, 2.4).translate(0, 0.85, 3.4), new THREE.MeshStandardMaterial({ color: '#1b2329', roughness: 0.1, metalness: 0.6 }))
  const flat = (points: [number, number][], thick: number) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
    return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2)
  }
  for (const side of [1, -1]) {
    add(flat([[0, 3], [side * 6.6, -3.4], [side * 6.6, -4.8], [0, -4.6]], 0.16))
    add(flat([[0, -5], [side * 3, -7.4], [side * 3, -8.3], [0, -7.6]], 0.12))
    add(flat([[0, -3.8], [2.6, -6.6], [2.6, -7.9], [0, -7.2]], 0.12).rotateZ(Math.PI / 2 - side * 0.25).translate(side * 0.9, 0.4, 0))
    add(new THREE.ConeGeometry(0.42, 3.4, 10).rotateX(-Math.PI / 2).translate(side * 0.5, 0, -9.2), fire)
  }
  return body
}

interface Run {
  mine: boolean
  at: THREE.Vector3
  turn: number
  spots: Point[]
  clock: number
  dropped: number
  jets: THREE.Group[]
  bombs: { body: THREE.Mesh; to: THREE.Vector3; from: THREE.Vector3; left: number }[]
  smoke: number
  loud: boolean
}

export class Raids {
  private runs: Run[] = []
  private plane: THREE.Group | null = null
  private shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.3, 4, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3d4436', roughness: 0.7 }))

  private scene: THREE.Scene
  private floor: (x: number, z: number) => number

  constructor(scene: THREE.Scene, floor: (x: number, z: number) => number) {
    this.scene = scene
    this.floor = floor
  }

  call(at: THREE.Vector3, turn: number, spots: Point[], mine = true) {
    this.runs.push({ at: at.clone(), turn, spots, clock: 0, dropped: 0, jets: [], bombs: [], smoke: 0, loud: false, mine })
  }

  update(delta: number, smoke: (at: THREE.Vector3) => void, roar: () => void) {
    const landed: { at: THREE.Vector3; mine: boolean }[] = []
    for (const run of [...this.runs]) {
      run.clock += delta
      run.smoke -= delta
      if (run.smoke <= 0 && run.clock < WARN + FAR / SPEED) {
        run.smoke = 0.09
        smoke(run.at)
      }
      const ahead = new THREE.Vector3(Math.sin(run.turn), 0, Math.cos(run.turn))
      const aside = new THREE.Vector3(ahead.z, 0, -ahead.x)
      const along = (run.clock - WARN) * SPEED - FAR
      if (run.clock >= WARN && !run.jets.length) {
        this.plane ??= jet()
        run.jets = [0, 1].map(() => this.plane!.clone())
        this.scene.add(...run.jets)
      }
      if (!run.loud && along > -SPEED * 1.1) {
        run.loud = true
        roar()
      }
      run.jets.forEach((body, i) => {
        body.position.copy(run.at).addScaledVector(ahead, along - i * 26).addScaledVector(aside, i * 24).setY(run.at.y + HIGH + i * 5 + Math.max(0, along) ** 2 * 0.0006)
        body.lookAt(body.position.clone().addScaledVector(ahead, 10).setY(body.position.y + Math.max(0, along) * 0.012))
      })
      while (run.dropped < run.spots.length && along > run.dropped * GAP - 60) {
        const [x, z] = run.spots[run.dropped++]
        const body = this.shell.clone()
        const to = new THREE.Vector3(x, this.floor(x, z) + 0.4, z)
        this.scene.add(body)
        run.bombs.push({ body, to, from: to.clone().addScaledVector(ahead, -60).setY(run.at.y + HIGH - 2), left: FALL + (run.dropped - 1) * 0.1 })
      }
      for (const bomb of [...run.bombs]) {
        bomb.left -= delta
        const share = Math.max(0, Math.min(1, 1 - bomb.left / FALL))
        bomb.body.visible = bomb.left < FALL
        bomb.body.position.lerpVectors(bomb.from, bomb.to, share).setY(bomb.from.y + (bomb.to.y - bomb.from.y) * share ** 1.7)
        bomb.body.lookAt(bomb.to)
        if (bomb.left > 0) continue
        this.scene.remove(bomb.body)
        run.bombs.splice(run.bombs.indexOf(bomb), 1)
        landed.push({ at: bomb.to, mine: run.mine })
      }
      if (along < FAR * 1.5 || run.bombs.length) continue
      this.scene.remove(...run.jets)
      this.runs.splice(this.runs.indexOf(run), 1)
    }
    return landed
  }
}
