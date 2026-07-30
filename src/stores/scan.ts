import { defineStore } from 'pinia'
import type {
  ScanAnalysisResult,
  Unsubscribe,
  scanProgressResult
} from '../../shared/types'
import { useHistoryStore } from './history'

let unsubscribeScanProgress: Unsubscribe | null = null

interface ScanState {
  activePath: string
  activeTask: scanProgressResult | null
  analysis: ScanAnalysisResult | null
  analysisStatus: 'idle' | 'analyzing' | 'ready' | 'error'
  errorMessage: string
  listenerReady: boolean
}

const createInitialTask = (taskId: string): scanProgressResult => ({
  taskId,
  progress: 0,
  sendCount: 500,
  cancel: false,
  status: 'running',
  startedAt: Date.now(),
  scannedCount: 0,
  folderCount: 0,
  totalBytes: 0,
  successCount: 0,
  errorCount: 0,
  files: [],
  phase: 'metadata',
  heartbeatAt: Date.now(),
  hashedFiles: 0,
  hashBytesRead: 0
})

export const useScanStore = defineStore('scan', {
  state: (): ScanState => ({
    activePath: '',
    activeTask: null,
    analysis: null,
    analysisStatus: 'idle',
    errorMessage: '',
    listenerReady: false
  }),
  getters: {
    isScanning: (state) => state.activeTask?.status === 'running',
    scannedCount: (state) => state.activeTask?.scannedCount ?? 0,
    successCount: (state) => state.activeTask?.successCount ?? 0,
    errorCount: (state) => state.activeTask?.errorCount ?? 0
  },
  actions: {
    initialize() {
      this.registerScanProgressListener()
    },
    registerScanProgressListener() {
      unsubscribeScanProgress?.()
      unsubscribeScanProgress = window.electronAPI.onScanProgress((progress) => {
        if (this.activeTask && progress.taskId !== this.activeTask.taskId) return
        if (
          this.activeTask
          && this.activeTask.status !== 'running'
          && progress.status === 'running'
        ) return
        this.activeTask = progress
      })
      this.listenerReady = true
    },
    disposeScanProgressListener() {
      unsubscribeScanProgress?.()
      unsubscribeScanProgress = null
      this.listenerReady = false
    },
    async chooseAndStart() {
      this.initialize()
      this.errorMessage = ''

      const selection = await window.electronAPI.selectFolder()
      if (!selection.success || !selection.path) return null

      return this.startPath(selection.path)
    },
    async startPath(filePath: string) {
      this.initialize()
      this.errorMessage = ''
      const taskId = `scan-${crypto.randomUUID()}`
      this.activePath = filePath
      this.activeTask = createInitialTask(taskId)
      this.analysis = null
      this.analysisStatus = 'idle'

      try {
        const result = await window.electronAPI.createAtask(filePath, taskId)
        if (!this.activeTask || this.activeTask.taskId === result.taskId) {
          this.activeTask = result
        }
        if (result.status === 'completed') {
          this.analysisStatus = 'analyzing'
          try {
            this.analysis = await window.electronAPI.analyzeScan(result.taskId)
            this.analysisStatus = 'ready'
          } catch (error) {
            this.analysisStatus = 'error'
            this.errorMessage = error instanceof Error ? error.message : 'AI 分析失败'
          }
        }
        await useHistoryStore().refreshHistory().catch(() => undefined)
        return result
      } catch (error) {
        this.activeTask = null
        this.errorMessage = error instanceof Error ? error.message : '扫描任务启动失败'
        await useHistoryStore().refreshHistory().catch(() => undefined)
        throw error
      }
    },
    async cancel() {
      if (!this.activeTask || this.activeTask.status !== 'running') return null
      const result = await window.electronAPI.cancelAtask(this.activeTask.taskId)
      if (!result.success) return result
      if (result.task) this.activeTask = result.task
      if (result.historySaveFailed) {
        this.errorMessage = '扫描已停止，但历史记录保存失败。'
        return result
      }
      await useHistoryStore().refreshHistory().catch(() => undefined)
      return result
    }
  }
})
