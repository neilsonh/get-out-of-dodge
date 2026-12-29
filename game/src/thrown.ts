import * as THREE from 'three'
import type { Field } from './field'
import type { Thrown } from './goods'
import type { Gun } from './goods'
import { modelShot, modelThrown } from './guns'
import type { Ground } from './town'

interface Piece {
  mine: boolean
  kind: Thrown
  body: THREE.Object3D
  speed: THREE.Vector3
  left: number
}

const FUSE: Record<Thrown, number> = { frag: 2.2, flash: 1.5, claymore: 0, strike: 1.6, nuke: 0 }

interface Flying {
  mine: boolean
  gun: Gun
  body: THREE.Object3D
  speed: THREE.Vector3
  drop: number
  left: number
  trail: number
}

export class Throws {
  private pieces: Piece[] = []
  private flying: Flying[] = []

  constructor(private scene: THREE.Scene, private ground: Ground, private field: Field) {}

  toss(kind: Thrown, from: THREE.Vector3, toward: THREE.Vector3, mine = true) {
    const body = modelThrown(kind)
    body.getObjectByName('ring')?.removeFromParent()
    body.position.copy(from)
    this.scene.add(body)
    this.pieces.push({ kind, body, speed: toward.clone().multiplyScalar(17).add(new THREE.Vector3(0, 4, 0)), left: FUSE[kind], mine })
  }

  launch(gun: Gun, from: THREE.Vector3, toward: THREE.Vector3, speed: number, drop: number, mine = true) {
    const body = modelShot(gun)
    body.position.copy(from)
    body.lookAt(from.clone().add(toward))
    this.scene.add(body)
    this.flying.push({ gun, body, speed: toward.clone().multiplyScalar(speed), drop, left: 6, trail: 0, mine })
  }

  fly(delta: number, touches: (at: THREE.Vector3) => boolean, trail: (at: THREE.Vector3, gun: Gun) => void) {
    const burst: { gun: Gun; at: THREE.Vector3; mine: boolean }[] = []
    for (const shot of [...this.flying]) {
      const { body, speed } = shot
      shot.left -= delta
      speed.y -= shot.drop * delta
      const steps = Math.max(1, Math.ceil((speed.length() * delta) / 0.4))
      let done = shot.left <= 0
      for (let i = 0; i < steps && !done; i++) {
        const before = body.position.clone()
        body.position.addScaledVector(speed, delta / steps)
        const { x, y, z } = body.position
        if (!this.field.solid(x, z, 1) && this.ground.at(x, z) + 0.12 < y && !touches(body.position)) continue
        if (!touches(body.position)) body.position.copy(before)
        done = true
      }
      body.lookAt(body.position.clone().add(speed))
      if (shot.gun === 'm79') body.rotateZ(shot.left * 30)
      shot.trail += speed.length() * delta
      while (shot.trail > 0.7) {
        shot.trail -= 0.7
        trail(body.position.clone().addScaledVector(speed, -(shot.trail + 0.25) / speed.length()), shot.gun)
      }
      if (!done) continue
      this.scene.remove(body)
      body.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose()
      })
      this.flying.splice(this.flying.indexOf(shot), 1)
      burst.push({ gun: shot.gun, at: body.position.clone(), mine: shot.mine })
    }
    return burst
  }

  update(delta: number) {
    const burst: { kind: Thrown; at: THREE.Vector3; mine: boolean }[] = []
    for (const piece of [...this.pieces]) {
      const { body, speed } = piece
      piece.left -= delta
      speed.y -= 16 * delta
      const before = body.position.clone()
      body.position.addScaledVector(speed, delta)
      if (this.field.solid(body.position.x, body.position.z, 1)) {
        body.position.x = before.x
        body.position.z = before.z
        speed.x *= -0.35
        speed.z *= -0.35
      }
      const floor = this.ground.at(body.position.x, body.position.z) + 0.2
      if (body.position.y < floor) {
        body.position.y = floor
        speed.set(speed.x * 0.6, Math.abs(speed.y) > 1.5 ? Math.abs(speed.y) * 0.35 : 0, speed.z * 0.6)
      }
      body.rotation.x += Math.hypot(speed.x, speed.z) * delta
      body.rotation.z += Math.hypot(speed.x, speed.z) * delta * 0.6
      if (piece.left > 0) continue
      this.scene.remove(body)
      body.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose()
      })
      this.pieces.splice(this.pieces.indexOf(piece), 1)
      burst.push({ kind: piece.kind, at: body.position.clone(), mine: piece.mine })
    }
    return burst
  }
}
