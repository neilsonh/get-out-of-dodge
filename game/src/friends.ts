import type * as THREE from 'three'
import type { Party } from './party'
import { readSelf } from './hunt'
import type { Move, Person } from './person'

const LAID = 0.27
const paced = (speed: number): Move => (speed > 6.5 ? 'sprint' : speed > 2.8 ? 'run' : speed > 0.3 ? 'walk' : 'idle')

export class Friends {
  constructor(scene: THREE.Scene, private people: Person[], private party: Party) {
    for (const { body } of people) {
      body.visible = false
      body.rotation.order = 'YXZ'
      scene.add(body)
    }
  }

  private person(seat: number) {
    const others = Array.from({ length: this.people.length + 1 }, (_, one) => one).filter((one) => one !== this.party.seat)
    return this.people[others.indexOf(seat)]
  }

  update(delta: number, now: number) {
    const shown = new Set<Person>()
    for (const [seat, track] of this.party.tracks) {
      const [person, pose] = [this.person(seat), track.at(now)]
      if (!person || !pose) continue
      shown.add(person)
      person.body.visible = true
      person.body.position.set(pose.x, pose.y, pose.z)
      person.body.rotation.set(0, pose.facing, 0)
      const { alive } = readSelf(this.party.selves.get(seat))
      const move = alive ? paced(pose.speed) : 'idle'
      person.update(delta, move, move === 'idle' ? undefined : pose.speed)
      if (alive) continue
      person.body.rotation.x = -Math.PI / 2
      person.body.position.y += LAID
      person.body.updateWorldMatrix(true, true)
      person.crumple(1)
    }
    for (const person of this.people) if (!shown.has(person)) person.body.visible = false
  }
}
