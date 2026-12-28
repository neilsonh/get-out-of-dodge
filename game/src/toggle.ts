import type { Object3D, Vector3 } from 'three'

export function kneed(arm: number, stroke: number, travel: number) {
  return Math.acos(Math.max(-1, 1 - (travel * stroke) / (2 * arm)))
}

export function knee(action: Object3D, link: Object3D, travel: number, stroke: number) {
  const [rear, joint] = [action.userData.rest as Vector3, link.userData.rest as Vector3]
  const arm = joint.z - rear.z
  const bend = kneed(arm, stroke, travel)
  action.rotation.x = -bend
  link.rotation.x = bend
  link.position.set(joint.x, rear.y + arm * Math.sin(bend), rear.z + arm * Math.cos(bend))
}
