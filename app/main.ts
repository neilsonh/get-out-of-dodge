import { readFileSync } from 'node:fs'
import { cpus, freemem, release, totalmem } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, Menu, session, shell, systemPreferences, type MenuItemConstructorOptions } from 'electron'
import { findHome } from '../game/home.ts'
import { readKey } from '../game/key.ts'
import { openLog } from '../game/log.ts'
import { openRenewal, settled, type Edition } from '../game/renew.ts'
import { serve } from '../game/serve.ts'

const MAC = process.platform === 'darwin'
const NATURAL = 'com.apple.swipescrolldirection'
const ALLOWED = ['pointerLock', 'fullscreen']
const program = join(process.resourcesPath, 'program')
const layer = process.env.DODGE_LAYER ?? program
const edition = JSON.parse(process.env.DODGE_EDITION ?? '{}') as Edition
const data = process.env.DODGE_DATA ?? join(app.getPath('userData'), 'game')
const python = join(program, 'python', ...(MAC ? ['bin', 'python3'] : ['python.exe']))
const home = findHome({ ...process.env, DODGE_PROGRAM: layer, DODGE_DATA: data, DODGE_PYTHON: python, DODGE_MODELS: join(program, 'models'), DODGE_EXTENSIONS: join(program, 'extensions') })
const note = openLog(home.log, () => readKey(home.key))
const said = (problem: unknown) => (problem instanceof Error ? (problem.stack ?? problem.message) : String(problem))
const gigabytes = (bytes: number) => (bytes / 2 ** 30).toFixed(1)

let game: Awaited<ReturnType<typeof serve>> | null = null
let window: BrowserWindow | null = null
let closed = false

const turned = (natural: boolean) => `Object.defineProperty(WheelEvent.prototype, 'webkitDirectionInvertedFromDevice', { value: ${natural}, configurable: true }); 0`

function open(url: string) {
  window = new BrowserWindow({ width: 1440, height: 900, minWidth: 800, minHeight: 600, backgroundColor: '#14181d', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } })
  window.webContents.setWindowOpenHandler(({ url: link }) => {
    if (link.startsWith('https://')) void shell.openExternal(link)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event) => {
    if (new URL(event.url).origin !== new URL(url).origin) event.preventDefault()
  })
  if (MAC) window.webContents.on('dom-ready', () => void window?.webContents.executeJavaScript(turned(systemPreferences.getUserDefault(NATURAL, 'boolean'))))
  window.webContents.on('console-message', ({ level, message, sourceId, lineNumber }) => level === 'error' && note('page', `${message} (${sourceId}:${lineNumber})`))
  window.webContents.on('render-process-gone', (_, { reason, exitCode }) => note('page', `ended: ${reason} ${exitCode}`))
  window.webContents.on('did-fail-load', (_, code, text) => note('page', `did not load: ${code} ${text}`))
  window.on('closed', () => (window = null))
  window.webContents.once('did-finish-load', () => settled(data))
  void window.loadURL(url)
}

async function describe() {
  note('window', `started ${edition.version} ${process.platform} ${release()} ${process.arch}`)
  note('window', `processor ${cpus()[0]?.model.trim()}, ${cpus().length} threads, ${gigabytes(totalmem())} GB memory, ${gigabytes(freemem())} GB free`)
  const { gpuDevice = [], auxAttributes } = (await app.getGPUInfo('complete')) as { gpuDevice?: { active: boolean; vendorId: number; deviceId: number }[]; auxAttributes?: { glRenderer?: string } }
  for (const { active, vendorId, deviceId } of gpuDevice) note('window', `graphics chip ${vendorId.toString(16)}:${deviceId.toString(16)}${active ? ' in use' : ''}`)
  note('window', `graphics ${auxAttributes?.glRenderer ?? 'unknown'}, webgl ${app.getGPUFeatureStatus().webgl}`)
}

async function start() {
  void describe().catch((problem) => note('window', said(problem)))
  if (MAC) systemPreferences.registerDefaults({ [NATURAL]: true })
  const menu: MenuItemConstructorOptions[] = [...(MAC ? [{ role: 'appMenu' } as const] : []), { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }, { label: 'Log file', click: () => shell.showItemInFolder(home.log) }] }]
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu))
  const mic = !MAC || readFileSync(join(process.resourcesPath, '..', 'Info.plist')).includes('NSMicrophoneUsageDescription')
  session.defaultSession.setPermissionRequestHandler((_, asked, answer, details) => {
    if (asked !== 'media') return answer(ALLOWED.includes(asked))
    const kinds = 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
    if (!mic || kinds.length !== 1 || kinds[0] !== 'audio') return answer(false)
    if (!MAC) return answer(true)
    void systemPreferences.askForMediaAccess('microphone').then(answer, () => answer(false))
  })
  session.defaultSession.setPermissionCheckHandler((_, asked, __, { mediaType }) => ALLOWED.includes(asked) || (asked === 'media' && mic && mediaType === 'audio'))
  const again = () => {
    app.relaunch()
    app.quit()
  }
  const renewal = openRenewal({ data, folder: layer, own: edition, note, again, source: process.env.DODGE_SOURCE })
  game = await serve(home, undefined, renewal)
  if (!closed) open(game.url)
}

function fail(problem: unknown) {
  note('window', said(problem))
  dialog.showErrorBox(app.getName(), `Could not start\n\nLog file: ${home.log}`)
  app.quit()
}

process.on('uncaughtException', (problem) => note('window', said(problem)))
process.on('unhandledRejection', (problem) => note('window', said(problem)))
app.on('child-process-gone', (_, { type, reason, exitCode }) => reason !== 'clean-exit' && note('window', `${type} ended: ${reason} ${exitCode}`))
app.commandLine.appendSwitch('force_high_performance_gpu')

app.on('second-instance', () => {
  if (window?.isMinimized()) window.restore()
  window?.focus()
})
app.on('window-all-closed', () => app.quit())
app.on('before-quit', (event) => {
  if (closed) return
  event.preventDefault()
  void (game?.close() ?? Promise.resolve()).finally(() => {
    closed = true
    app.quit()
  })
})
void app.whenReady().then(start).catch(fail)
