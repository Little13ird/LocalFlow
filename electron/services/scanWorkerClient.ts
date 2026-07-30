import { Worker } from 'node:worker_threads'
import type {
  ScanWorkerCommand,
  ScanWorkerEvent,
  ScanWorkerProgress
} from '../../shared/scanWorker'
import type { ScanTaskOptions } from '../../shared/settings'

interface RunScanOptions {
  taskId: string
  rootPath: string
  databasePath: string
  options: Readonly<ScanTaskOptions>
  onProgress: (progress: ScanWorkerProgress) => void
}

interface ActiveScan {
  taskId: string
  resolve: (result: { cancelled: boolean; progress: ScanWorkerProgress }) => void
  reject: (error: Error) => void
  onProgress: (progress: ScanWorkerProgress) => void
}

let worker: Worker | null = null
let activeScan: ActiveScan | null = null

function createWorker() {
  const workerUrl = new URL(import.meta.url)
  workerUrl.pathname = workerUrl.pathname.replace(/[^/]+$/, 'scanWorker.js')
  const instance = new Worker(workerUrl)
  instance.unref()
  instance.on('message', (event: ScanWorkerEvent) => {
    if (!activeScan) return
    if (event.type === 'progress') {
      if (event.progress.taskId === activeScan.taskId) {
        activeScan.onProgress(event.progress)
      }
      return
    }
    if (event.type === 'complete') {
      if (event.progress.taskId !== activeScan.taskId) return
      const current = activeScan
      activeScan = null
      current.resolve({
        cancelled: event.cancelled,
        progress: event.progress
      })
      return
    }
    if (event.taskId === activeScan.taskId) {
      const current = activeScan
      activeScan = null
      const error = new Error(event.message) as NodeJS.ErrnoException & { path?: string }
      error.code = event.code
      error.path = event.path
      current.reject(error)
    }
  })
  instance.on('error', (error) => {
    const current = activeScan
    activeScan = null
    worker = null
    current?.reject(error)
  })
  instance.on('exit', (code) => {
    const current = activeScan
    activeScan = null
    worker = null
    if (current) {
      current.reject(new Error(`扫描 Worker 提前退出，代码 ${code}`))
    }
  })
  return instance
}

function getWorker() {
  if (!worker) worker = createWorker()
  return worker
}

export function runScanInWorker(options: RunScanOptions) {
  if (activeScan) {
    return Promise.reject(new Error('已有扫描任务正在运行'))
  }

  return new Promise<{ cancelled: boolean; progress: ScanWorkerProgress }>(
    (resolve, reject) => {
      activeScan = {
        taskId: options.taskId,
        resolve,
        reject,
        onProgress: options.onProgress
      }
      try {
        const command: ScanWorkerCommand = {
          type: 'start',
          taskId: options.taskId,
          rootPath: options.rootPath,
          databasePath: options.databasePath,
          options: { ...options.options }
        }
        getWorker().postMessage(command)
      } catch (error) {
        activeScan = null
        reject(error instanceof Error ? error : new Error('无法启动扫描 Worker'))
      }
    }
  )
}

export function cancelWorkerScan(taskId: string) {
  if (activeScan?.taskId !== taskId || !worker) return false
  const command: ScanWorkerCommand = { type: 'cancel', taskId }
  worker.postMessage(command)
  return true
}

export async function shutdownScanWorker() {
  if (!worker) return
  const currentWorker = worker
  const command: ScanWorkerCommand = { type: 'shutdown' }
  currentWorker.postMessage(command)
  worker = null
  activeScan = null
  await currentWorker.terminate()
}
