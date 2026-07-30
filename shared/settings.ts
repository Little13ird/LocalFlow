export interface AppSettings {
  largeFileThresholdBytes: number
  historyLimit: 5 | 10 | 20
  reduceMotion: boolean
}

export interface ScanTaskOptions {
  largeFileThresholdBytes: number
  skipSymbolicLinks: boolean
}

export const LARGE_FILE_THRESHOLD_OPTIONS = [
  100 * 1024 * 1024,
  500 * 1024 * 1024,
  1024 * 1024 * 1024
] as const

export const DEFAULT_APP_SETTINGS: Readonly<AppSettings> = Object.freeze({
  largeFileThresholdBytes: 500 * 1024 * 1024,
  historyLimit: 10,
  reduceMotion: false
})
