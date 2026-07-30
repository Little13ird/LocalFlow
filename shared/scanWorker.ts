import type { FileInsert, ScanPerformanceStats, ScanPhase } from './types'
import type { ScanTaskOptions } from './settings'

export interface ScanWorkerStartMessage {
  type: 'start'
  taskId: string
  rootPath: string
  databasePath: string
  options: ScanTaskOptions
}

export interface ScanWorkerCancelMessage {
  type: 'cancel'
  taskId: string
}

export interface ScanWorkerShutdownMessage {
  type: 'shutdown'
}

export type ScanWorkerCommand =
  | ScanWorkerStartMessage
  | ScanWorkerCancelMessage
  | ScanWorkerShutdownMessage

export interface ScanWorkerProgress {
  taskId: string
  scannedCount: number
  successCount: number
  errorCount: number
  folderCount: number
  totalBytes: number
  recentFiles: FileInsert[]
  phase: ScanPhase
  heartbeatAt: number
  currentFile?: string
  currentFileSize?: number
  hashedFiles: number
  hashBytesRead: number
  performance: ScanPerformanceStats
}

export interface ScanWorkerProgressMessage {
  type: 'progress'
  progress: ScanWorkerProgress
}

export interface ScanWorkerCompleteMessage {
  type: 'complete'
  cancelled: boolean
  progress: ScanWorkerProgress
}

export interface ScanWorkerErrorMessage {
  type: 'error'
  taskId: string
  message: string
  code?: string
  path?: string
}

export type ScanWorkerEvent =
  | ScanWorkerProgressMessage
  | ScanWorkerCompleteMessage
  | ScanWorkerErrorMessage
