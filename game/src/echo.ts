const [RAYS, FAR, STEP] = [12, 24, 1.5]

export function openness(solid: (x: number, z: number) => boolean, x: number, z: number) {
  let total = 0
  for (let i = 0; i < RAYS; i++) {
    const [dx, dz] = [Math.sin((i * Math.PI * 2) / RAYS), Math.cos((i * Math.PI * 2) / RAYS)]
    let far = STEP
    while (far < FAR && !solid(x + dx * far, z + dz * far)) far += STEP
    total += Math.min(far, FAR) / FAR
  }
  return total / RAYS
}
