export interface Settings {
  sound: number
  mouse: number
  night: boolean
  first: boolean
}

const START: Settings = { sound: 1, mouse: 1, night: false, first: false }

function load(): Settings {
  try {
    return { ...START, ...JSON.parse(localStorage.getItem('settings') ?? '{}') }
  } catch {
    return { ...START }
  }
}

export const settings = load()

export function keep(change: Partial<Settings>) {
  Object.assign(settings, change)
  localStorage.setItem('settings', JSON.stringify(settings))
}
