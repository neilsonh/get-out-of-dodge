import type { Cop } from './cops'
import type { Shop } from './doors'
import type { Field } from './field'
import { postSpots } from './gates'
import type { Walls } from './player'
import { wave } from './rounds'
import type { Ground, Point } from './town'

export const SQUAD = 3
const [NEAR, GONE] = [110, 130]
const TOUGH = 1.7

export class Sentries {
  private gate: Shop | null = null
  private round = 0

  constructor(private squad: Cop[], private gates: Shop[], private ground: Ground, private walls: Walls, private field: Field) {}

  get alerted() {
    return this.squad.filter((cop) => cop.standing && !cop.post).length
  }

  gap(x: number, z: number) {
    return Math.min(...this.gates.map(({ door }) => Math.hypot(door[0] - x, door[1] - z)))
  }

  update(x: number, z: number, round: number) {
    if (!this.gates.length || this.alerted) return
    const away = ({ door }: Shop) => Math.hypot(door[0] - x, door[1] - z)
    if (this.gate && away(this.gate) > GONE && round > this.round) this.gate = null
    const gate = this.gates.reduce((a, b) => (away(b) < away(a) ? b : a))
    if (gate === this.gate || away(gate) > NEAR) return
    this.gate = gate
    this.round = round
    const { ground, walls, field } = this
    const reached = (px: number, pz: number) => !field.solid(px, pz) && walls.clear(px, pz, 0.5) && field.clear(...gate.door, px, pz, undefined, 0)
    postSpots(gate.door, gate.out, reached).forEach((post: Point, i) => {
      const cop = this.squad[i]
      cop.leave()
      cop.arrive(post[0], ground.floor(...post), post[1], wave(Math.max(1, round)).health * TOUGH, 3.8, 'swat', post)
      cop.person.body.rotation.y = Math.atan2(post[0] - gate.door[0], post[1] - gate.door[1])
    })
  }
}
