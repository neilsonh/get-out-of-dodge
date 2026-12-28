const [UP, DOWN] = [0.35, 0.13]

export const DRAWN = 0.35

export function drawing({ raise, change, busy, delta }: { raise: number; change: boolean; busy: boolean; delta: number }): [next: boolean, raise: number] {
  if (!change && !busy) return [false, Math.min(1, raise + delta / UP)]
  const left = Math.max(0, raise - delta / DOWN)
  return [change && left === 0, left]
}

export const STOWED = 4 / 60
export const BACK = 5 / 60
const [HID, GONE] = [0.4, 0.57]
const RISEN = 0.14
const SUNK = 0.1

export const stowing = (since: number) => 1 - Math.min(1, Math.max(0, since / STOWED)) ** (2 / 3)

export function dipped(since: number, left: number, hid = HID, gone = GONE) {
  const into = Math.max(0, Math.min(1, hid + ((1 - hid) * (since - STOWED)) / (RISEN - STOWED), gone + (left - BACK) / SUNK))
  return 1 - into * into * (3 - 2 * into)
}

export const returned = (swing: number, raise: number) => Math.max(0, Math.min(1, (BACK - swing + (raise - DRAWN) * UP) / (BACK + (1 - DRAWN) * UP)))
