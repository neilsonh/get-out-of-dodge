import * as THREE from 'three'
import type { Model } from './guns'
import { eased } from './hold'
import type { Prop } from './mounts'
import type { Person } from './person'

const PALM = 0.08
const HOOK = 0.088
const ANCHOR = new THREE.Vector3()

export interface Aim {
  at: THREE.Vector3
  toward: THREE.Vector3
  cant: number
  down: THREE.Vector3
  away: THREE.Vector3 | null
  share: number
  steady: boolean
}

export function draw(person: Person, model: Model, prop: Prop, nock: THREE.Vector3, { at, toward, cant, down, away, share, steady }: Aim) {
  const { body, holds } = model
  const place = () => {
    body.up.set(0, 1, 0)
    body.position.copy(at)
    body.lookAt(at.clone().add(toward))
    body.rotateZ(cant)
    body.updateMatrixWorld(true)
  }
  place()
  const facing = (way: THREE.Vector3) => way.clone().transformDirection(body.matrixWorld)
  for (let i = 0; i < 4; i++) {
    for (const side of ['L', 'R'] as const) {
      if (side === 'R' && share > 0) continue
      const spot = side === 'L' ? body.localToWorld(holds.L.palm.clone()).addScaledVector(facing(holds.L.along), -PALM) : body.localToWorld(ANCHOR.copy(nock).clone()).addScaledVector(facing(new THREE.Vector3(0, 0, 1)), -HOOK)
      const gap = person.shoulder(side, new THREE.Vector3()).sub(spot)
      const over = gap.length() - person.span(side) * 0.97
      if (over <= 0) continue
      gap.normalize().multiplyScalar(over)
      if (steady) person.nudge(gap.negate())
      else at.add(gap)
      place()
    }
  }
  const [left, up, ahead] = [0, 1, 2].map((axis) => new THREE.Vector3().setFromMatrixColumn(body.matrixWorld, axis))
  const settle = (side: 'L' | 'R', palm: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3, elbow: THREE.Vector3, most: number, reach = PALM) => {
    const hand = along.clone()
    for (let i = 0; i < 4; i++) {
      person.grasp(side, palm.clone().addScaledVector(hand, -reach), elbow)
      hand.copy(eased(person.forearm(side), along, most))
    }
    person.grasp(side, palm.clone().addScaledVector(hand, -reach), elbow)
    person.orient(side, hand, across.clone().addScaledVector(hand, -across.dot(hand)).normalize())
  }
  settle('L', body.localToWorld(holds.L.palm.clone()), facing(holds.L.along), facing(holds.L.across), left.clone().addScaledVector(down, 0.8), 0.9)
  person.wrap('L', body, holds.L, true)
  const fingers = body.localToWorld(nock.clone())
  if (away) fingers.lerp(away, share)
  const along = ahead.clone().addScaledVector(up, share * 0.8).normalize()
  settle('R', fingers, along, up, left.clone().multiplyScalar(-0.9).addScaledVector(up, 0.12).addScaledVector(down, share), 0.7, HOOK)
  person.curl('R', 1.05 - share * 0.35, 1.0 - share * 0.3)
}
