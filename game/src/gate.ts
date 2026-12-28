import type { Mesh, Object3D } from 'three'
import { level, type Plan, type Reload } from './reload.ts'

const TURN = Math.PI / 3
const PUSH = 0.42

export function gated(time: number, count: number, spent: number, live: number): Plan {
  const plan: Plan = { long: 0, left: [[0, 'home'], [0.3, 'barrel']], right: [[0, 'home']], travel: [[0, 0]], lid: [[0, 0], [0.08, 0], [0.24, 1]], turn: [[0, -0.5], [0.1, -0.5], [0.24, 0]], beats: [[0.1, 'open']] }
  const { left, right, travel, lid, turn, beats } = plan
  let at = 0.32
  for (let i = 0; i < spent; i++) {
    const each = time * PUSH
    left.push([at, 'barrel'], [at + each * 0.45, 'back'], [at + each * 0.9, 'barrel'])
    travel.push([at, 0], [at + each * 0.45, 1], [at + each * 0.9, 0])
    beats.push([at + each * 0.4, 'eject'])
    turn!.push([at + each * 0.6, i], [at + each, i + 1])
    at += each
  }
  if (count && live) turn!.push([at + time * 0.3, spent], [at + time * 0.3 + Math.min(live * 0.06, time * 0.6), spent + live])
  for (let i = 0; i < count; i++) {
    left.push([at + time * 0.3, 'pouch'], [at + time * 0.36, 'pouch'], [at + time * 0.74, 'breech'], [at + time * 0.92, 'pressed'])
    beats.push([at + time * 0.36, 'round'], [at + time * 0.9, 'load'])
    turn!.push([at + time * 0.96, spent + live + i], [at + time * 1.2, spent + live + i + 1])
    at += time
  }
  const last = turn![turn!.length - 1][1]
  left.push([at + 0.34, 'home'])
  right.push([at + 0.34, 'home'])
  lid.push([at + 0.12, 1], [at + 0.24, 0])
  turn!.push([at + 0.14, last], [at + 0.28, last + 0.5])
  beats.push([at + 0.23, 'close'])
  plan.long = at + 0.36
  return plan
}

export function chambered(drum: Object3D, loading: Reload | null, clip: number, loaded: number, cleared: number) {
  const cases = drum.children.filter((part): part is Mesh => part.name === 'cases')
  const show = (from: number, count: number) => {
    for (const { geometry } of cases) {
      const each = (geometry.index?.count ?? geometry.attributes.position.count) / clip
      geometry.setDrawRange(from * each, count * each)
    }
  }
  if (!loading) return show(0, clip - Math.min(cleared, clip - loaded))
  const { plan, clock, job } = loading
  const spent = job.spent ?? 0
  const gone = plan.beats.filter(([at, beat]) => beat === 'eject' && at <= clock).length
  const turned = level(plan.turn!, clock)
  if (gone < spent) show(gone, spent + (job.live ?? 0) - gone)
  else show(0, loaded)
  drum.rotation.z = (1.5 + turned - (gone < spent ? 0 : spent)) * TURN
}
