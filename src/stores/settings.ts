import { defineStore } from 'pinia'
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings
} from '../../shared/settings'

interface SettingsState {
  values: AppSettings
  loading: boolean
  saving: boolean
  initialized: boolean
  error: string
}

const applySettings = (settings: AppSettings) => {
  document.documentElement.dataset.reduceMotion = String(settings.reduceMotion)
  document.documentElement.dataset.theme = 'light'
}

let initializationPromise: Promise<void> | null = null
let pendingSaveCount = 0

export const useSettingsStore = defineStore('settings', {
  state: (): SettingsState => ({
    values: { ...DEFAULT_APP_SETTINGS },
    loading: false,
    saving: false,
    initialized: false,
    error: ''
  }),
  actions: {
    async initialize(force = false) {
      if (initializationPromise) return initializationPromise
      if (this.initialized && !force) return
      this.loading = true
      this.error = ''

      const operation = (async () => {
        this.values = await window.electronAPI.getSettings()
        this.initialized = true
        applySettings(this.values)
      })()
      initializationPromise = operation

      try {
        await operation
      } catch (error) {
        this.error = error instanceof Error ? error.message : '设置加载失败'
        throw error
      } finally {
        this.loading = false
        initializationPromise = null
      }
    },
    async update(patch: Partial<AppSettings>) {
      pendingSaveCount += 1
      this.saving = true
      this.error = ''
      try {
        this.values = await window.electronAPI.updateSettings(patch)
        applySettings(this.values)
        return this.values
      } catch (error) {
        this.error = error instanceof Error ? error.message : '设置保存失败'
        throw error
      } finally {
        pendingSaveCount -= 1
        this.saving = pendingSaveCount > 0
      }
    },
    async reset() {
      pendingSaveCount += 1
      this.saving = true
      this.error = ''
      try {
        this.values = await window.electronAPI.resetSettings()
        applySettings(this.values)
        return this.values
      } catch (error) {
        this.error = error instanceof Error ? error.message : '恢复默认设置失败'
        throw error
      } finally {
        pendingSaveCount -= 1
        this.saving = pendingSaveCount > 0
      }
    }
  }
})
