import { app, BrowserWindow, protocol, dialog, session } from 'electron'
import path from 'path'
import { registerHandlers } from './ipc/handlers'
import { getDb } from './db'
import { getCacheDir, getLibraryDir } from './cache'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#111111',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  })

  // Block all new window opens and navigation away from the app origin (prod only)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  if (!process.env['ELECTRON_RENDERER_URL']) {
    win.webContents.on('will-navigate', (e, url) => {
      const current = win.webContents.getURL()
      if (current && !url.startsWith(current)) e.preventDefault()
    })
  }

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

function setupAutoUpdater(): void {
  // Only run updater in production builds
  if (process.env['ELECTRON_RENDERER_URL']) return

  import('electron-updater').then(({ autoUpdater }) => {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true

    autoUpdater.on('update-downloaded', () => {
      dialog.showMessageBox({
        type: 'info',
        title: 'Update ready',
        message: 'A new version of Sampler has been downloaded.',
        detail: 'It will be installed when you quit the app.',
        buttons: ['Install Now', 'Later']
      }).then(({ response }) => {
        if (response === 0) autoUpdater.quitAndInstall()
      })
    })

    autoUpdater.checkForUpdates().catch(() => {
      // Silently ignore — no internet, no GitHub token in dev, etc.
    })
  }).catch(() => {
    // electron-updater not available (dev without package)
  })
}

// ccMixter has a legacy SSL cert that Chromium rejects; allow only for that exact hostname
app.on('certificate-error', (event, _webContents, url, _error, _cert, callback) => {
  try {
    const { hostname } = new URL(url)
    if (hostname === 'ccmixter.org' || hostname === 'www.ccmixter.org') {
      event.preventDefault()
      callback(true)
      return
    }
  } catch { /* ignore malformed URLs */ }
  callback(false)
})

app.whenReady().then(() => {
  const isDev = !!process.env['ELECTRON_RENDERER_URL']

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const csp = isDev
      // Dev: permissive — Vite HMR needs ws:, unsafe-eval for sourcemaps
      ? "default-src 'self' 'unsafe-inline' 'unsafe-eval' ws: wss: http: https: localfile: data: blob:"
      // Prod: strict
      : "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' localfile: https: http:; img-src 'self' data: https:; connect-src https: http:"
    callback({
      responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] }
    })
  })

  // Serve local audio files from cache/library dirs only — no arbitrary path access
  protocol.registerFileProtocol('localfile', (request, callback) => {
    const cacheDir = path.resolve(getCacheDir()) + path.sep
    const libDir = path.resolve(getLibraryDir()) + path.sep
    try {
      const decoded = decodeURIComponent(request.url.replace('localfile://', ''))
      if (decoded.includes('\0')) { callback({ error: -10 }); return }
      const resolved = path.resolve(decoded)
      if (!resolved.startsWith(cacheDir) && !resolved.startsWith(libDir)) {
        callback({ error: -10 }) // net::ERR_ACCESS_DENIED
        return
      }
      callback({ path: resolved })
    } catch {
      callback({ error: -10 })
    }
  })

  getDb()
  registerHandlers()
  createWindow()
  setupAutoUpdater()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
