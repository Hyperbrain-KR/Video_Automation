// Canvas 데스크톱 앱 — 배포된 웹(Vercel)을 창 하나로 띄운다.
// 화면·기능 업데이트는 웹 배포로 자동 반영되고, 이 파일은 창 껍데기만 담당한다.
//
// 구글은 앱 안에 들어간 창에서 하는 로그인을 막으므로, 로그인은 기본 브라우저에서 하고
// 끝나면 canvas-desktop://auth?state=…#access_token=… 주소로 앱에 돌아온다.
const { app, BrowserWindow, Menu, ipcMain, shell, screen, webContents, dialog } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const crypto = require('node:crypto')

const APP_URL = 'https://canvas-smoky-one.vercel.app/'
const APP_ORIGIN = new URL(APP_URL).origin
const PROTOCOL = 'canvas-desktop'
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000
const OFFLINE_PAGE = path.join(__dirname, 'offline.html')
// 생성 결과 다운로드는 서버의 /api/download 를 거친다 (이 주소만 앱이 직접 받는다)
const DOWNLOAD_ORIGIN = 'https://videoautomation-production-77d5.up.railway.app'
const DOWNLOAD_PATH = '/api/download'
// 새 버전 설치 파일을 올려 두는 공개 저장소 (코드 없이 설치 파일만)
const APP_VERSION = require('./package.json').version
const RELEASES = { owner: 'Hyperbrain-KR', repo: 'canvas-desktop-releases' }
const RELEASE_DOWNLOAD_PREFIX = `https://github.com/${RELEASES.owner}/${RELEASES.repo}/releases/download/`
const UPDATE_CHECK_MS = 6 * 60 * 60 * 1000

let mainWindow = null
let pendingLogin = null      // { state, webContentsId, expiresAt }
let queuedDeepLink = null    // 앱이 준비되기 전에 들어온 로그인 복귀 주소

const isOurs = url => { try { return new URL(url).origin === APP_ORIGIN } catch { return false } }
const isOfflinePage = url => url.startsWith('file://') && decodeURIComponent(new URL(url).pathname).endsWith('/offline.html')
const openOutside = url => { if (/^https?:\/\//i.test(url)) shell.openExternal(url) }
const isDownloadUrl = url => {
  try { const u = new URL(url); return u.origin === DOWNLOAD_ORIGIN && u.pathname === DOWNLOAD_PATH } catch { return false }
}

// ── 하나만 실행 ─────────────────────────────────────────────────────────────
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  if (process.defaultApp && process.argv[1]) {
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])])
  } else {
    app.setAsDefaultProtocolClient(PROTOCOL)
  }

  // Windows: 로그인 복귀 주소가 두 번째 실행의 인자로 들어온다
  app.on('second-instance', (_e, argv) => {
    const link = argv.find(a => a.startsWith(`${PROTOCOL}://`))
    if (link) handleDeepLink(link)
    focusMain()
  })
  // macOS: 로그인 복귀 주소가 open-url 로 들어온다
  app.on('open-url', (e, url) => {
    e.preventDefault()
    if (app.isReady()) handleDeepLink(url)
    else queuedDeepLink = url
  })

  app.whenReady().then(() => {
    createMainWindow()
    setupAutoUpdate()
    if (queuedDeepLink) { handleDeepLink(queuedDeepLink); queuedDeepLink = null }
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow() })
  })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}

// ── 창 위치·크기 기억 ────────────────────────────────────────────────────────
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json')
function loadBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
    const visible = screen.getAllDisplays().some(({ workArea: w }) =>
      b.x < w.x + w.width - 80 && b.x + b.width > w.x + 80 && b.y >= w.y - 10 && b.y < w.y + w.height - 80)
    return visible ? b : null
  } catch { return null }
}
function saveBounds(win) {
  try {
    fs.writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }))
  } catch { /* 저장 실패는 무시 */ }
}

const webPreferences = () => ({
  preload: path.join(__dirname, 'preload.cjs'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  spellcheck: false,
})

function createMainWindow() {
  const saved = loadBounds()
  mainWindow = new BrowserWindow({
    width: saved?.width ?? 1440,
    height: saved?.height ?? 900,
    x: saved?.x,
    y: saved?.y,
    minWidth: 900,
    minHeight: 600,
    title: 'Canvas',
    backgroundColor: '#14111C',
    autoHideMenuBar: true,
    show: false,
    webPreferences: webPreferences(),
  })
  if (saved?.maximized) mainWindow.maximize()
  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('close', () => saveBounds(mainWindow))
  mainWindow.on('closed', () => { mainWindow = null })
  mainWindow.loadURL(APP_URL)
}

function focusMain() {
  if (!mainWindow) return createMainWindow()
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

// ── 모든 창 공통: 바깥 주소는 기본 브라우저로, 연결 실패 화면, 우클릭 메뉴 ─────────
app.on('web-contents-created', (_e, wc) => {
  // 새 창: 같은 사이트(예: 스토리보드)는 앱 창으로, 그 외는 기본 브라우저로
  wc.setWindowOpenHandler(({ url }) => {
    if (isDownloadUrl(url)) { wc.downloadURL(url); return { action: 'deny' } }
    if (isOurs(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1280, height: 860, backgroundColor: '#14111C', autoHideMenuBar: true,
          webPreferences: webPreferences(),
        },
      }
    }
    openOutside(url)
    return { action: 'deny' }
  })

  wc.on('will-navigate', (e, url) => {
    if (isOurs(url) || isOfflinePage(url)) return
    e.preventDefault()
    // 예전 웹 화면(다운로드 링크 이동)도 브라우저를 띄우지 않고 앱이 받는다
    if (isDownloadUrl(url)) wc.downloadURL(url)
    else openOutside(url)
  })

  wc.on('did-fail-load', (_e, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3 /* 사용자가 취소 */ || !isOurs(url)) return
    wc.loadFile(OFFLINE_PAGE, { query: { retry: url } })
  })

  wc.on('context-menu', (_e, p) => {
    const items = []
    if (p.isEditable) {
      items.push({ role: 'cut', label: '잘라내기' }, { role: 'copy', label: '복사' },
        { role: 'paste', label: '붙여넣기' }, { type: 'separator' }, { role: 'selectAll', label: '모두 선택' })
    } else if (p.selectionText) {
      items.push({ role: 'copy', label: '복사' })
    }
    if (p.mediaType === 'image' && p.srcURL) {
      if (items.length) items.push({ type: 'separator' })
      items.push({ label: '이미지 복사', click: () => wc.copyImageAt(p.x, p.y) })
    }
    if (items.length) Menu.buildFromTemplate(items).popup()
  })
})

// 권한(클립보드 등)은 Canvas 사이트에만
app.whenReady().then(() => {
  const { session } = require('electron')
  session.defaultSession.setPermissionRequestHandler((wc, _perm, cb, details) =>
    cb(isOurs(details.requestingUrl || wc.getURL())))
  session.defaultSession.setPermissionCheckHandler((_wc, _perm, origin) => isOurs(origin))
  session.defaultSession.on('will-download', handleDownload)
})

// ── 다운로드: 다운로드 폴더에 바로 저장하고 진행 상황을 웹 화면에 알린다 ──────────
let nextDownloadId = 1
const downloads = new Map()      // id → { item, path, wc }
const reservedPaths = new Set()  // 받는 중인 파일 경로 (같은 이름 겹침 방지)

function safeName(name) {
  const cleaned = String(name || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').trim()
  return cleaned || 'download'
}

// 같은 이름이 있으면 "이름 (1).확장자" 처럼 번호를 붙인다
function uniquePath(dir, name) {
  const ext = path.extname(name)
  const base = name.slice(0, name.length - ext.length)
  for (let n = 0; n < 1000; n++) {
    const p = path.join(dir, n === 0 ? name : `${base} (${n})${ext}`)
    if (!reservedPaths.has(p) && !fs.existsSync(p)) return p
  }
  return path.join(dir, `${base} (${Date.now()})${ext}`)
}

function updateDockProgress() {
  const win = mainWindow
  if (!win || win.isDestroyed()) return
  let received = 0, total = 0, active = 0
  for (const d of downloads.values()) {
    if (d.item.getState() !== 'progressing') continue
    active++
    received += d.item.getReceivedBytes()
    total += d.item.getTotalBytes()
  }
  if (!active) win.setProgressBar(-1)
  else if (total > 0) win.setProgressBar(Math.min(received / total, 1))
  else win.setProgressBar(2) // 크기를 모르면 '진행 중' 표시
}

function handleDownload(_e, item, wc) {
  const id = nextDownloadId++
  const filePath = uniquePath(app.getPath('downloads'), safeName(item.getFilename()))
  item.setSavePath(filePath)
  reservedPaths.add(filePath)
  const entry = { item, path: filePath, wc }
  downloads.set(id, entry)

  const send = state => {
    if (!wc || wc.isDestroyed()) return
    wc.send('download:event', {
      id, state,
      filename: path.basename(filePath),
      url: item.getURL(),
      received: item.getReceivedBytes(),
      total: item.getTotalBytes(),
    })
  }

  let lastSent = 0
  send('progressing')
  item.on('updated', (_ev, state) => {
    const now = Date.now()
    if (now - lastSent < 200) return
    lastSent = now
    send(state === 'interrupted' ? 'progressing' : state)
    updateDockProgress()
  })
  item.once('done', (_ev, state) => {
    reservedPaths.delete(filePath)
    const sourceUrl = item.getURLChain()[0] ?? item.getURL()
    if (state === 'completed' && pendingInstallers.delete(sourceUrl)) openInstaller(filePath)
    send(state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'failed')
    if (state === 'completed' && process.platform === 'darwin') app.dock?.downloadFinished(filePath)
    updateDockProgress()
    // '폴더에서 보기'용으로 완료된 항목은 잠시 남겨 둔다
    setTimeout(() => downloads.delete(id), 10 * 60 * 1000)
  })
}

ipcMain.handle('download:start', (e, url) => {
  if (!isOurs(e.senderFrame?.url ?? '')) throw new Error('not allowed')
  if (typeof url !== 'string' || !isDownloadUrl(url)) throw new Error('unexpected download url')
  e.sender.downloadURL(url)
  return true
})

ipcMain.handle('download:show', (e, id) => {
  if (!isOurs(e.senderFrame?.url ?? '')) throw new Error('not allowed')
  const d = downloads.get(id)
  if (!d || d.item.getState() !== 'completed' || !fs.existsSync(d.path)) return false
  shell.showItemInFolder(d.path)
  return true
})

ipcMain.handle('download:cancel', (e, id) => {
  if (!isOurs(e.senderFrame?.url ?? '')) throw new Error('not allowed')
  const d = downloads.get(id)
  if (d && d.item.getState() === 'progressing') d.item.cancel()
  return true
})

// ── 구글 로그인 (기본 브라우저 → 앱 복귀) ────────────────────────────────────
ipcMain.handle('login:begin', e => {
  if (!isOurs(e.senderFrame?.url ?? '')) throw new Error('not allowed')
  const state = crypto.randomUUID()
  pendingLogin = { state, webContentsId: e.sender.id, expiresAt: Date.now() + LOGIN_TIMEOUT_MS }
  return `${PROTOCOL}://auth?state=${state}`
})

ipcMain.handle('login:open', (e, url) => {
  if (!isOurs(e.senderFrame?.url ?? '') || !pendingLogin) throw new Error('not allowed')
  const u = new URL(url)
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.supabase.co') || u.pathname !== '/auth/v1/authorize') {
    throw new Error('unexpected login url')
  }
  return shell.openExternal(u.toString())
})

function handleDeepLink(link) {
  let u
  try { u = new URL(link) } catch { return }
  if (u.protocol !== `${PROTOCOL}:` || u.hostname !== 'auth') return

  const login = pendingLogin
  if (!login || login.state !== u.searchParams.get('state') || Date.now() > login.expiresAt) {
    focusMain()
    return // 이 앱이 시작한 로그인이 아니면 무시
  }
  pendingLogin = null

  const wc = webContents.fromId(login.webContentsId)
  const target = new URL(wc && !wc.isDestroyed() && isOurs(wc.getURL()) ? wc.getURL() : APP_URL)
  // 성공: #access_token=… 을 그대로 넘기면 웹의 Supabase 가 세션을 저장한다
  // 실패: ?error=… / #error=… 를 넘기면 웹의 로그인 화면이 안내 문구를 띄운다
  target.hash = u.hash
  for (const k of ['error', 'error_code', 'error_description']) {
    const v = u.searchParams.get(k)
    if (v) target.searchParams.set(k, v)
  }

  const win = wc && !wc.isDestroyed() ? BrowserWindow.fromWebContents(wc) : mainWindow
  if (win) {
    // 주소에서 # 뒤만 바뀌면 페이지를 새로 읽지 않으므로, 그 경우 새로고침해서 토큰을 읽게 한다
    const page = win.webContents
    const reloadOnHashOnly = () => page.reload()
    page.once('did-navigate-in-page', reloadOnHashOnly)
    page.once('did-navigate', () => page.removeListener('did-navigate-in-page', reloadOnHashOnly))
    page.loadURL(target.toString())
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  } else {
    createMainWindow()
    mainWindow.loadURL(target.toString())
  }
}

// ── 앱 새 버전 ────────────────────────────────────────────────────────────────
// 윈도우: 뒤에서 받아 두고 "다시 시작"을 누르면 설치 (서명 없이도 됨)
// 맥: 애플 서명이 없으면 자동 교체가 막히므로, 설치 파일(dmg)을 받아 열어 주고 사용자가 끌어다 놓는다
let updateReadyVersion = null
const pendingInstallers = new Set()

const broadcast = (channel, payload) => {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload)
}

function setupAutoUpdate() {
  if (process.platform !== 'win32' || !app.isPackaged) return
  const { autoUpdater } = require('electron-updater')
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-downloaded', info => {
    updateReadyVersion = info.version
    broadcast('update:event', { state: 'ready', version: info.version })
  })
  autoUpdater.on('error', () => { /* 다음 확인 때 다시 시도 */ })
  const check = () => autoUpdater.checkForUpdates().catch(() => {})
  check()
  setInterval(check, UPDATE_CHECK_MS)
}

function openInstaller(filePath) {
  shell.openPath(filePath)
  const win = BrowserWindow.getFocusedWindow() ?? mainWindow
  const opts = {
    type: 'info',
    buttons: ['Canvas 끝내기', '나중에'],
    defaultId: 0,
    cancelId: 1,
    message: '새 버전 설치 파일을 열었어요',
    detail: 'Canvas를 끝낸 뒤, 열린 창에서 Canvas 아이콘을 응용 프로그램(Applications) 폴더로 끌어다 놓고 "대치"를 누르세요.',
  }
  const p = win ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts)
  p.then(({ response }) => { if (response === 0) app.quit() })
}

ipcMain.handle('app:info', e => {
  if (!isOurs(e.senderFrame?.url ?? '')) throw new Error('not allowed')
  return { version: APP_VERSION, platform: process.platform, updateReady: updateReadyVersion }
})

ipcMain.handle('update:install', e => {
  if (!isOurs(e.senderFrame?.url ?? '')) throw new Error('not allowed')
  if (process.platform !== 'win32' || !updateReadyVersion) return false
  require('electron-updater').autoUpdater.quitAndInstall()
  return true
})

ipcMain.handle('update:download', (e, url) => {
  if (!isOurs(e.senderFrame?.url ?? '')) throw new Error('not allowed')
  if (typeof url !== 'string' || !url.startsWith(RELEASE_DOWNLOAD_PREFIX) || !/\.(dmg|exe)$/i.test(url)) {
    throw new Error('unexpected installer url')
  }
  pendingInstallers.add(url)
  e.sender.downloadURL(url)
  return true
})
