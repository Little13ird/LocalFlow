import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '../../shared/ipc'
import type { AppSettings } from '../../shared/settings'
import {
  clearScanHistory,
  trimScanHistory
} from '../services/database/scanTaskRepository'
import {
  getSettings,
  resetSettings,
  updateSettings
} from '../services/settingsService'

export function registerSettingsIPC() {
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => getSettings())
  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_UPDATE,
    async (_event, patch: Partial<AppSettings>) => {
      if (process.env.VITE_DEV_SERVER_URL) {
        console.info('[Settings:IPC] update received', Object.keys(patch))
      }
      const settings = await updateSettings(patch)
      trimScanHistory(settings.historyLimit)
      return settings
    }
  )
  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_RESET,
    async () => {
      const settings = await resetSettings()
      trimScanHistory(settings.historyLimit)
      return settings
    }
  )
  ipcMain.handle(IPC_CHANNELS.CLEAR_SCAN_HISTORY, () => clearScanHistory())
}
