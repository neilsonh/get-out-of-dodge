export const READY = 0.3
const [LASTS, REFILL] = [7, 4]

export interface Breath {
  left: number
  spent: boolean
}

export function breathe({ left, spent }: Breath, running: boolean, delta: number, wind = 1): Breath {
  const next = running ? Math.max(0, left - delta / (LASTS * wind)) : Math.min(1, left + delta / REFILL)
  return { left: next, spent: next <= 0 || (spent && next < READY) }
}
