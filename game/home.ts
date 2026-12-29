import { join, win32 } from 'node:path'

export interface Home {
  app: boolean
  program: string
  data: string
  towns: string
  raw: string
  key: string
  log: string
  shared: string
  built: string
  python: string
  env: NodeJS.ProcessEnv
}

const LEAKS = ['PYTHONHOME', 'PYTHONPATH', 'PYTHONSTARTUP', 'VIRTUAL_ENV', 'GDAL_DATA', 'GDAL_DRIVER_PATH', 'PROJ_LIB', 'PROJ_DATA', 'HF_HOME']

export function findHome(told: NodeJS.ProcessEnv = process.env, windows = process.platform === 'win32'): Home {
  const app = Boolean(told.DODGE_DATA)
  const program = told.DODGE_PROGRAM ?? join(import.meta.dirname, '..')
  const data = told.DODGE_DATA ?? program
  const key = told.DODGE_KEY ?? join(data, '.env')
  const own = app
    ? {
        ...Object.fromEntries(Object.entries(told).filter(([name]) => !LEAKS.includes(name))),
        DODGE_KEY: key,
        HF_HOME: join(data, 'cache'),
        HF_HUB_OFFLINE: '1',
        PYTHONDONTWRITEBYTECODE: '1',
        PYTHONNOUSERSITE: '1',
        ...(windows ? { SSL_CERT_FILE: win32.join(win32.dirname(told.DODGE_PYTHON ?? ''), 'Lib', 'site-packages', 'certifi', 'cacert.pem') } : {}),
      }
    : told
  return {
    app,
    program,
    data,
    towns: join(data, 'towns'),
    raw: join(data, 'raw'),
    key,
    log: join(data, 'log.txt'),
    shared: join(program, 'towns', 'shared'),
    built: told.DODGE_BUILT ?? join(program, 'game', 'dist'),
    python: told.DODGE_PYTHON ?? join(program, '.venv', ...(windows ? ['Scripts', 'python.exe'] : ['bin', 'python'])),
    env: { ...own, PYTHONUTF8: '1' },
  }
}
