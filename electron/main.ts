import { app, BrowserWindow } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {  registerSystemIPC } from './ipc/system'
import {  getPageList, registerCancelScan, registerFileIPC, registerFileScanProgressIPC, registerScanAnalysisIPC, registerScanHistoryIPC, registerSelectFolderIPC } from './ipc/file'
import { initDatabase } from './services/database/sqlite'
import { initializeScanTaskMaintenance } from './services/ScanManager'
import { registerSettingsIPC } from './ipc/settings'
import { initializeSettings } from './services/settingsService'
import { shutdownScanWorker } from './services/scanWorkerClient'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

export let win: BrowserWindow | null

async function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    center: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    icon: path.join(process.env.VITE_PUBLIC, 'electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    await win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    await win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }

}
// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('before-quit', () => {
  void shutdownScanWorker()
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    void createWindow().catch((error) => {
      console.error('Failed to recreate the application window:', error)
    })
  }
})
export function setWindow(window: BrowserWindow) {

  win = window
}
async function bootstrap() {
  await app.whenReady()
  await initializeSettings()

  registerSystemIPC()
  registerSettingsIPC()
  registerFileIPC()
  registerSelectFolderIPC()
  registerFileScanProgressIPC()
  registerCancelScan()
  registerScanAnalysisIPC()
  registerScanHistoryIPC()
  initDatabase()
  initializeScanTaskMaintenance()
  getPageList()
  await createWindow()
}

void bootstrap().catch((error) => {
  console.error('LocalFlow failed to start:', error)
  app.quit()
})
