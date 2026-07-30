import type {
  CancelScanResult,
  ScanHistoryRecord,
  ScanPerformanceStats,
  scanProgressResult
} from '../../shared/types'
import { IPC_CHANNELS } from '../../shared/ipc'
import { win } from '../main'
import { performance } from 'node:perf_hooks'
import { getFiles } from './database/fileRepository'
import { initDatabase } from './database/sqlite'
import {
  createScanTask,
  finalizeFailedScanTask,
  finalizeScanTask,
  getScanHistoryByTaskId,
  recoverInterruptedScanTasks,
  trimScanHistory
} from './database/scanTaskRepository'
import { getCurrentSettings } from './settingsService'
import {
  cancelWorkerScan,
  runScanInWorker
} from './scanWorkerClient'
import type { ScanWorkerProgress } from '../../shared/scanWorker'
import type { ScanTaskOptions } from '../../shared/settings'
import {
  normalizeScanRoot,
  validateScanRoot
} from './scanRootValidator'

const tasks = new Map<string, scanProgressResult>()
const cancelWaiters = new Map<string, Array<(result: CancelScanResult) => void>>()

export function initializeScanTaskMaintenance() {
  recoverInterruptedScanTasks()
}

export function getTaskData(task: scanProgressResult) {
  const startedAt = performance.now()
  win?.webContents.send(IPC_CHANNELS.FILE_SCAN, {
    ...task,
    files: task.files.slice(-20)
  })
  const ipcMs = performance.now() - startedAt
  if (task.performance) task.performance.ipcMs += ipcMs
}

export function getList(taskId: string, page: number, size: number) {
  return getFiles(taskId, page, size)
}

function resolveCancelWaiters(taskId: string, result: CancelScanResult) {
  const waiters = cancelWaiters.get(taskId) ?? []
  cancelWaiters.delete(taskId)
  for (const resolve of waiters) resolve(result)
}

function waitForCancellation(taskId: string) {
  return new Promise<CancelScanResult>((resolve) => {
    const waiters = cancelWaiters.get(taskId) ?? []
    waiters.push(resolve)
    cancelWaiters.set(taskId, waiters)
  })
}

function persistFinalTask(task: scanProgressResult) {
  const historyRecord = finalizeScanTask(
    task.taskId,
    task.status === 'completed' ? 'completed' : 'cancelled',
    {
      fileCount: task.successCount,
      folderCount: task.folderCount,
      totalBytes: task.totalBytes,
      durationMs: Math.max(0, Date.now() - task.startedAt),
      errorCount: task.errorCount
    }
  )
  if (!historyRecord) {
    const error = new Error('扫描结果未能持久化') as NodeJS.ErrnoException
    error.code = 'SCAN_FINALIZE_FAILED'
    throw error
  }
  return { historyRecord, historySaveFailed: false }
}

function trimFinalHistory(
  taskId: string,
  persisted: {
    historyRecord?: ScanHistoryRecord
    historySaveFailed: boolean
  }
) {
  try {
    trimScanHistory(getCurrentSettings().historyLimit)
  } catch (error) {
    persisted.historySaveFailed = true
    console.error(`Failed to trim scan history after ${taskId}:`, error)
  }
  return persisted
}

// 创建扫描任务
export async function createAtask(filePath: string, taskId: string) {
  const startedAt = Date.now()
  let rootPath = filePath
  let rootValidationError: unknown
  try {
    rootPath = normalizeScanRoot(filePath)
  } catch (error) {
    rootValidationError = error
  }
  const initialTask: scanProgressResult = {
    taskId,
    progress: 0,
    sendCount: 500,
    cancel: false,
    status: 'running',
    startedAt,
    scannedCount: 0,
    folderCount: 0,
    totalBytes: 0,
    successCount: 0,
    errorCount: 0,
    files: [],
    phase: 'metadata',
    heartbeatAt: startedAt,
    hashedFiles: 0,
    hashBytesRead: 0
  }

  const taskSettings = getCurrentSettings()
  const scanOptions: Readonly<ScanTaskOptions> = Object.freeze({
    largeFileThresholdBytes: taskSettings.largeFileThresholdBytes,
    skipSymbolicLinks: true
  })
  if (process.env.VITE_DEV_SERVER_URL) {
    console.info('[Settings:Scan] task options', {
      largeFileThresholdBytes: scanOptions.largeFileThresholdBytes,
      skipSymbolicLinks: scanOptions.skipSymbolicLinks
    })
  }
  createScanTask(taskId, rootPath, scanOptions.largeFileThresholdBytes)
  tasks.set(taskId, initialTask)

  try {
    if (rootValidationError) throw rootValidationError
    rootPath = await validateScanRoot(rootPath)
    getTaskData(initialTask)

    const result = await runScanInWorker({
      taskId,
      rootPath,
      databasePath: initDatabase().name,
      options: scanOptions,
      onProgress: (progress) => updateTaskFromWorker(progress)
    })

    const task = tasks.get(taskId)
    if (!task) return undefined
    const finalTask: scanProgressResult = {
      ...task,
      ...toTaskCounters(result.progress),
      cancel: task.cancel || result.cancelled,
      status: task.cancel || result.cancelled ? 'canceled' : 'completed',
      files: []
    }
    const persisted = persistFinalTask(finalTask)
    tasks.set(taskId, finalTask)
    // The terminal record already exists at this point. Notify Renderer before
    // potentially expensive old-snapshot trimming so the UI cannot remain
    // visually stuck in the running state.
    getTaskData(finalTask)
    trimFinalHistory(taskId, persisted)
    logScanPerformance(finalTask)

    if (finalTask.status === 'canceled') {
      resolveCancelWaiters(taskId, {
        success: true,
        status: 'cancelled',
        taskId,
        task: finalTask,
        ...persisted
      })
    }

    tasks.delete(taskId)
    return finalTask
  } catch (error) {
    const failedTask: scanProgressResult = {
      ...(tasks.get(taskId) ?? initialTask),
      cancel: false,
      status: 'failed'
    }
    tasks.set(taskId, failedTask)
    const failure = error as NodeJS.ErrnoException & { path?: string }
    let historyRecord: ScanHistoryRecord | undefined
    let historySaveFailed = false
    try {
      historyRecord = finalizeFailedScanTask(
        taskId,
        {
          fileCount: failedTask.successCount,
          folderCount: failedTask.folderCount,
          totalBytes: failedTask.totalBytes,
          durationMs: Math.max(0, Date.now() - failedTask.startedAt),
          errorCount: Math.max(1, failedTask.errorCount)
        },
        {
          message: error instanceof Error ? error.message : '扫描任务执行失败',
          code: failure.code,
          path: failure.path
        }
      )
    } catch (historyError) {
      historySaveFailed = true
      console.error(`Failed to save failed scan history for ${taskId}:`, historyError)
    }
    const persisted = { historyRecord, historySaveFailed }
    getTaskData(failedTask)
    trimFinalHistory(taskId, persisted)
    logScanPerformance(failedTask)
    resolveCancelWaiters(taskId, {
      success: false,
      status: 'not-found',
      taskId,
      task: failedTask,
      ...persisted
    })
    tasks.delete(taskId)
    throw error
  }
}

function toTaskCounters(progress: ScanWorkerProgress) {
  return {
    scannedCount: progress.scannedCount,
    successCount: progress.successCount,
    errorCount: progress.errorCount,
    folderCount: progress.folderCount,
    totalBytes: progress.totalBytes,
    files: progress.recentFiles,
    phase: progress.phase,
    heartbeatAt: progress.heartbeatAt,
    currentFile: progress.currentFile,
    currentFileSize: progress.currentFileSize,
    hashedFiles: progress.hashedFiles,
    hashBytesRead: progress.hashBytesRead,
    performance: progress.performance
  }
}

function updateTaskFromWorker(progress: ScanWorkerProgress) {
  const task = tasks.get(progress.taskId)
  if (!task) return
  if (task.status !== 'running') return
  const nextTask: scanProgressResult = {
    ...task,
    ...toTaskCounters(progress),
    status: task.cancel ? 'canceled' : 'running'
  }
  tasks.set(progress.taskId, nextTask)
  if (!task.cancel) getTaskData(nextTask)
}

function logScanPerformance(task: scanProgressResult) {
  if (!task.performance) return
  const performanceStats: ScanPerformanceStats = {
    ...task.performance,
    ipcMs: Math.round(task.performance.ipcMs * 100) / 100
  }
  console.info('[scan-performance]', JSON.stringify({
    taskId: task.taskId,
    status: task.status,
    ...performanceStats
  }))
}

export async function cancelScan(taskId: string): Promise<CancelScanResult> {
  const task = tasks.get(taskId)
  if (!task) {
    const historyRecord = getScanHistoryByTaskId(taskId)
    if (historyRecord?.status === 'cancelled') {
      return {
        success: true,
        status: 'cancelled',
        taskId,
        historyRecord
      }
    }
    return {
      success: false,
      status: 'not-found',
      taskId,
      message: '扫描任务已结束或不存在'
    }
  }

  if (task.status !== 'running') {
    const historyRecord = getScanHistoryByTaskId(taskId)
    if (task.status === 'canceled' && !historyRecord) {
      return waitForCancellation(taskId)
    }
    return {
      success: task.status === 'canceled',
      status: task.status === 'canceled' ? 'cancelled' : 'not-found',
      taskId,
      task,
      historyRecord,
      message: task.status === 'completed' ? '扫描任务已经完成' : undefined
    }
  }

  const canceledTask: scanProgressResult = {
    ...task,
    cancel: true,
    status: 'canceled'
  }
  tasks.set(taskId, canceledTask)
  cancelWorkerScan(taskId)

  return waitForCancellation(taskId)
}
