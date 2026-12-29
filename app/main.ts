import { join } from 'node:path'
import { app, BrowserWindow, Menu, session, shell, systemPreferences, type MenuItemConstructorOptions } from 'electron'
import { findHome } from '../game/home.ts'
import { serve } from '../game/serve.ts'

const MAC = process.platform === 'darwin'
const NATURAL = 'com.apple.swipescrolldirection'
const ALLOWED = ['pointerLock', 'fullscreen']
const program = join(process.resourcesPath, 'program')
if (process.env.DODGE_DATA) app.setPath('userData', join(process.env.DODGE_DATA, 'window'))
const data = process.env.DODGE_DATA ?? join(app.getPath('userData'), 'game')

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
  window.on('closed', () => (window = null))
  void window.loadURL(url)
}

async function start() {
  if (MAC) systemPreferences.registerDefaults({ [NATURAL]: true })
  const menu: MenuItemConstructorOptions[] = [...(MAC ? [{ role: 'appMenu' } as const] : []), { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }] }]
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu))
  session.defaultSession.setPermissionRequestHandler((_, asked, answer) => answer(ALLOWED.includes(asked)))
  session.defaultSession.setPermissionCheckHandler((_, asked) => ALLOWED.includes(asked))
  const python = join(program, 'python', ...(MAC ? ['bin', 'python3'] : ['python.exe']))
  const home = findHome({ ...process.env, DODGE_PROGRAM: program, DODGE_DATA: data, DODGE_PYTHON: python, DODGE_MODELS: join(program, 'models'), DODGE_EXTENSIONS: join(program, 'extensions') })
  game = await serve(home)
  if (!closed) open(game.url)
}

if (!app.requestSingleInstanceLock()) app.exit()
else {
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
  void app.whenReady().then(start)
}
