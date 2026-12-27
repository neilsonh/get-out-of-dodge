const BAND = 0.16

export const nudge = (at: number, wide: number) => {
  const share = at / wide
  const deep = share < 0.5 ? (BAND - share) / BAND : (share - 1 + BAND) / BAND
  return Math.min(1, Math.max(0, deep)) * (share < 0.5 ? 1 : -1)
}

export const ease = (from: number, to: number, rate: number, delta: number) => to + (from - to) * Math.exp(-rate * delta)

const LOOK = 0.6
const FEELERS = 6

export function ahead(open: (turn: number) => number, most: number) {
  let least = open(0)
  for (let i = 1; i <= FEELERS; i++) {
    const turn = (LOOK * i) / FEELERS
    const spare = (most * i) / FEELERS
    if (spare >= least) break
    least = Math.min(least, open(turn) + spare, open(-turn) + spare)
  }
  return least
}

export function room(clear: (along: number) => boolean, most: number, step = 0.05) {
  let far = 0
  while (far + step <= most + 1e-9 && clear(far + step)) far += step
  return far
}
