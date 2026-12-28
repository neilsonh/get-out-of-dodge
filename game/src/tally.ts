export const CAUSES = ['pictures', 'shapes', 'shaders', 'guns', 'game', 'drawing', 'gpu', 'arrivals', 'other'] as const
export type Cause = (typeof CAUSES)[number]

export interface Frame {
  part: string
  ms: number
  spent: Record<Cause, number>
  sent: number
  programs: number
}

export interface Row {
  part: string
  frames: number
  median: number
  most: number
  worst: number
  late: number
}

export const LATE = 1000 / 60
const SHOWN = 12

export const none = () => Object.fromEntries(CAUSES.map((cause) => [cause, 0])) as Record<Cause, number>

export function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

export function share(all: number[], part: number) {
  const sorted = [...all].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] ?? 0
}

export const parts = (frames: Frame[]) => [...new Set(frames.map(({ part }) => part))]

export function rows(frames: Frame[]): Row[] {
  return parts(frames).map((part) => {
    const all = frames.filter((frame) => frame.part === part).map(({ ms }) => ms)
    return { part, frames: all.length, median: share(all, 0.5), most: share(all, 0.99), worst: Math.max(...all), late: all.filter((ms) => ms > LATE).length }
  })
}

export function slow(frames: Frame[], shown = SHOWN) {
  const usual = new Map(parts(frames).map((part) => {
    const same = frames.filter((frame) => frame.part === part)
    return [part, Object.fromEntries(CAUSES.map((cause) => [cause, share(same.map(({ spent }) => spent[cause]), 0.5)])) as Record<Cause, number>]
  }))
  return frames
    .map((frame, at) => {
      const extra = (cause: Cause) => frame.spent[cause] - usual.get(frame.part)![cause]
      const cause = CAUSES.reduce((best, one) => (extra(one) > extra(best) ? one : best))
      return { at, part: frame.part, ms: frame.ms, cause, extra: extra(cause), sent: frame.sent, programs: frame.programs }
    })
    .filter(({ ms }) => ms > LATE)
    .sort((a, b) => b.ms - a.ms)
    .slice(0, shown)
}

export function stages(marks: { name: string; startTime: number }[], names: string[]) {
  let before = 0
  return names.flatMap((name) => {
    const mark = marks.find((one) => one.name === name)
    if (!mark) return []
    const ms = mark.startTime - before
    before = mark.startTime
    return [{ name, ms }]
  })
}
