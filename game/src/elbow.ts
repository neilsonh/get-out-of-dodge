import * as THREE from 'three'

export const UPPER = 0.2
export const FORE = 0.17
const GIVE = 0.005
const HURRY = 4

export interface Eye {
  at: THREE.Vector3
  share: number
}

export interface Bend {
  from: THREE.Vector3
  to: THREE.Vector3
  upper: number
  fore: number
}

const off = new THREE.Vector3()

export function apart(at: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3) {
  const line = to.clone().sub(from)
  const share = Math.min(1, Math.max(0, off.copy(at).sub(from).dot(line) / (line.lengthSq() || 1)))
  return at.distanceTo(line.multiplyScalar(share).add(from))
}

export function jointed({ from, to, upper, fore }: Bend, out: THREE.Vector3) {
  const line = to.clone().sub(from)
  const away = Math.min((upper + fore) * 0.995, Math.max(Math.abs(upper - fore) + 0.02, line.length()))
  line.normalize()
  const along = (upper * upper - fore * fore + away * away) / (2 * away)
  return from.clone().addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - along * along)))
}

export function clearance(bend: Bend, out: THREE.Vector3, eye: Eye) {
  const joint = jointed(bend, out)
  return Math.min(apart(eye.at, bend.from, joint) - UPPER * eye.share, apart(eye.at, joint, bend.to) - FORE * eye.share)
}

const turned = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

export function swivel(bend: Bend, wanted: THREE.Vector3, eye: Eye | null, last: THREE.Vector3 | null, most: number) {
  const line = bend.to.clone().sub(bend.from).normalize()
  const flat = (way: THREE.Vector3) => way.clone().addScaledVector(line, -way.dot(line))
  const safe = eye ? flat(bend.from.clone().sub(eye.at)) : flat(last ?? wanted)
  if (safe.lengthSq() < 1e-8) safe.copy(flat(new THREE.Vector3(0, -1, 0.01)))
  safe.normalize()
  const beside = line.clone().cross(safe)
  const angle = (way: THREE.Vector3) => Math.atan2(way.dot(beside), way.dot(safe))
  const at = (turn: number) => safe.clone().multiplyScalar(Math.cos(turn)).addScaledVector(beside, Math.sin(turn))
  let limit = Math.PI
  if (eye) {
    const enough = Math.min(0, clearance(bend, at(0), eye) - GIVE)
    if (clearance(bend, at(Math.PI), eye) < enough) {
      let low = 0
      for (let i = 0; i < 12; i++) {
        const middle = (low + limit) / 2
        if (clearance(bend, at(middle), eye) >= enough) low = middle
        else limit = middle
      }
      limit = low
    }
  }
  const kept = (turn: number) => (limit < Math.PI ? Math.min(limit, Math.max(-limit, turn)) : turn)
  const goal = angle(wanted)
  if (!last) return at(kept(goal))
  const was = angle(last)
  const eased = (turn: number, by: number) => was + Math.min(by, Math.max(-by, limit < Math.PI ? turn - was : turned(turn - was)))
  return at(eased(kept(eased(goal, most)), most * HURRY))
}
