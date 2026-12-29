import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { findHome } from '../home.ts'

test('in development everything stays in the project and the environment is passed on', () => {
  const home = findHome({ PATH: '/bin', PYTHONPATH: '/mine' }, false)
  assert.equal(home.data, home.program)
  assert.equal(home.towns, join(home.program, 'towns'))
  assert.equal(home.key, join(home.program, '.env'))
  assert.equal(home.python, join(home.program, '.venv', 'bin', 'python'))
  assert.deepEqual(home.env, { PATH: '/bin', PYTHONPATH: '/mine', PYTHONUTF8: '1' })
  assert.equal(findHome({}, true).python, join(home.program, '.venv', 'Scripts', 'python.exe'))
})

test('the app keeps the player\'s files out of the program and borrows no other Python', () => {
  const home = findHome({ DODGE_PROGRAM: '/app', DODGE_DATA: '/mine', DODGE_PYTHON: '/app/python', PYTHONPATH: '/other', PROJ_LIB: '/other', PATH: '/bin' })
  assert.deepEqual([home.app, home.program, home.python, home.towns, home.raw, home.key, home.shared], [true, '/app', '/app/python', join('/mine', 'towns'), join('/mine', 'raw'), join('/mine', '.env'), join('/app', 'towns', 'shared')])
  assert.equal(home.env.PYTHONPATH, undefined)
  assert.equal(home.env.PROJ_LIB, undefined)
  assert.deepEqual([home.env.DODGE_DATA, home.env.DODGE_KEY, home.env.HF_HUB_OFFLINE, home.env.PYTHONDONTWRITEBYTECODE], ['/mine', home.key, '1', '1'])
})

test('on Windows the builder brings its own list of trusted sites', () => {
  const told = { DODGE_DATA: 'C:\\mine', DODGE_PYTHON: 'C:\\app files\\python\\python.exe' }
  assert.equal(findHome(told, true).env.SSL_CERT_FILE, 'C:\\app files\\python\\Lib\\site-packages\\certifi\\cacert.pem')
  assert.equal(findHome(told, false).env.SSL_CERT_FILE, undefined)
})
