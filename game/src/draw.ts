const [UP, DOWN] = [0.38, 0.1]

export const DRAWN = 0.35

export function drawing({ raise, change, busy, delta }: { raise: number; change: boolean; busy: boolean; delta: number }): [next: boolean, raise: number] {
  if (!change && !busy) return [false, Math.min(1, raise + delta / UP)]
  const left = Math.max(0, raise - delta / DOWN)
  return [change && left === 0, left]
}
