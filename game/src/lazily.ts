export function lazily<K extends string, V>(keys: readonly K[], make: (key: K) => V) {
  const made = {} as Record<K, V>
  const drop = (key: K) =>
    Object.defineProperty(made, key, {
      configurable: true,
      enumerable: false,
      get() {
        const value = make(key)
        Object.defineProperty(made, key, { value, enumerable: true, configurable: true })
        return value
      },
    })
  keys.forEach(drop)
  return { made, drop, has: (key: K) => Object.prototype.propertyIsEnumerable.call(made, key) }
}

export function finish<T>(steps: Iterator<unknown, T>) {
  for (;;) {
    const { done, value } = steps.next()
    if (done) return value
  }
}
