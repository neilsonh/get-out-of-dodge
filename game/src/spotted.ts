const PLAIN = 0.6
const [STANDING, LOW] = [70, 35]
const GUARDED = 26
const CROUCHED = 0.55

export const cover = (plain: boolean) => (plain ? PLAIN : 1)

export const sight = (low: boolean, plain: boolean) => (low ? LOW : STANDING) * cover(plain)

export const guarded = (sight: number, low: boolean, cover: number) => Math.min(sight, GUARDED * (low ? CROUCHED : 1) * cover)

export const noticed = (away: number, range: number, low: boolean, cover: number) => (0.12 + 0.75 * (1 - away / range) ** 1.5) * (low ? 0.5 : 1) * cover
