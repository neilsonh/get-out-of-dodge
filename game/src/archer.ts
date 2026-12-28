import * as THREE from 'three'
import type { Model } from './guns'
import { eased } from './hold'
import type { Person } from './person'

const PALM = 0.08
const HOOK = 0.088
const AHEAD = new THREE.Vector3(0, 0, 1)
const DOWN = new THREE.Vector3(0, -1, 0)

export interface Aim {
  at: THREE.Vector3
  toward: THREE.Vector3
  cant: number
  steady: boolean
}

const facing = ({ body }: Model, way: THREE.Vector3) => way.clone().transformDirection(body.matrixWorld)

function settle(person: Person, side: 'L' | 'R', palm: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3, elbow: THREE.Vector3, most: number, reach = PALM) {
  const hand = along.clone()
  for (let i = 0; i < 4; i++) {
    person.grasp(side, palm.clone().addScaledVector(hand, -reach), elbow)
    hand.copy(eased(person.forearm(side), along, most))
  }
  person.grasp(side, palm.clone().addScaledVector(hand, -reach), elbow)
  person.orient(side, hand, across.clone().addScaledVector(hand, -across.dot(hand)).normalize())
}

export function draw(person: Person, model: Model, { at, toward, cant, steady }: Aim, nock: THREE.Vector3) {
  const { body, holds } = model
  const place = () => {
    body.up.set(0, 1, 0)
    body.position.copy(at)
    body.lookAt(at.clone().add(toward))
    body.rotateZ(cant)
    body.updateMatrixWorld(true)
  }
  place()
  for (let i = 0; i < 4; i++) {
    for (const side of ['L', 'R'] as const) {
      const spot = side === 'L' ? body.localToWorld(holds.L.palm.clone()).addScaledVector(facing(model, holds.L.along), -PALM) : body.localToWorld(nock.clone()).addScaledVector(facing(model, AHEAD), -HOOK)
      const gap = person.shoulder(side, new THREE.Vector3()).sub(spot)
      const over = gap.length() - person.span(side) * 0.97
      if (over <= 0) continue
      gap.normalize().multiplyScalar(over)
      if (steady) person.nudge(gap.negate())
      else at.add(gap)
      place()
    }
  }
  const left = facing(model, new THREE.Vector3(1, 0, 0))
  settle(person, 'L', body.localToWorld(holds.L.palm.clone()), facing(model, holds.L.along), facing(model, holds.L.across), left.addScaledVector(DOWN, 0.8), 0.9)
  person.wrap('L', body, holds.L, true)
  return body.localToWorld(nock.clone())
}

export function pluck(person: Person, model: Model, at: THREE.Vector3, share: number) {
  const [left, up, ahead] = [0, 1, 2].map((axis) => new THREE.Vector3().setFromMatrixColumn(model.body.matrixWorld, axis))
  const along = ahead.clone().addScaledVector(up, share * 0.8).normalize()
  settle(person, 'R', at, along, up, left.multiplyScalar(-0.9).addScaledVector(up, -0.12).addScaledVector(DOWN, share), 0.7, HOOK)
  person.curl('R', 1.05 - share * 0.35, 1.0 - share * 0.3)
}
