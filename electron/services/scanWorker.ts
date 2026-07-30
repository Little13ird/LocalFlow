import { parentPort } from 'node:worker_threads'
import type {
  ScanWorkerCommand,
  ScanWorkerEvent
} from '../../shared/scanWorker'
import { scanFiles } from './fileScanner'

const workerPort = parentPort
if (!workerPort) throw new Error('Scan worker must run inside worker_threads')

let activeTaskId: string | null = null
let cancelledTaskId: string | null = null
let activeAbortController: AbortController | null = null

const postEvent = (event: ScanWorkerEvent) => {
  workerPort.postMessage(event)
}

workerPort.on('message', (command: ScanWorkerCommand) => {
  if (command.type === 'shutdown') {
    cancelledTaskId = activeTaskId
    activeAbortController?.abort()
    return
  }

  if (command.type === 'cancel') {
    if (command.taskId === activeTaskId) {
      cancelledTaskId = command.taskId
      activeAbortController?.abort()
    }
    return
  }

  if (activeTaskId) {
    postEvent({
      type: 'error',
      taskId: command.taskId,
      message: '扫描 Worker 当前正在执行其他任务'
    })
    return
  }

  activeTaskId = command.taskId
  cancelledTaskId = null
  activeAbortController = new AbortController()
  if (process.env.VITE_DEV_SERVER_URL) {
    console.info('[Settings:Worker] received options', command.options)
  }
  void scanFiles({
    rootPath: command.rootPath,
    taskId: command.taskId,
    databasePath: command.databasePath,
    options: command.options,
    signal: activeAbortController.signal,
    isCancelled: () => cancelledTaskId === command.taskId,
    onProgress: (progress) => postEvent({ type: 'progress', progress })
  }).then((progress) => {
    postEvent({
      type: 'complete',
      cancelled: cancelledTaskId === command.taskId,
      progress
    })
  }).catch((error: unknown) => {
    const failure = error as NodeJS.ErrnoException & { path?: string }
    postEvent({
      type: 'error',
      taskId: command.taskId,
      message: error instanceof Error ? error.message : '扫描 Worker 执行失败',
      code: failure.code,
      path: failure.path
    })
  }).finally(() => {
    activeTaskId = null
    cancelledTaskId = null
    activeAbortController = null
  })
})
