export function start(wave: Float32Array, share = 0.03) {
  let peak = 0
  for (const value of wave) peak = Math.max(peak, Math.abs(value))
  const at = wave.findIndex((value) => Math.abs(value) > peak * share)
  return Math.max(0, at)
}
