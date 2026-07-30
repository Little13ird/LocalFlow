import { ipcRenderer, contextBridge, type IpcRendererEvent } from 'electron'
import {
 IPC_CHANNELS
} from '../shared/ipc'
import type {
  CancelScanResult,
  HistoryTaskDetail,
  HistoryTaskFilesPage,
  ScanAnalysisResult,
  ScanHistoryRecord,
  scanProgressResult,
  Unsubscribe
} from '../shared/types'
import type { AppSettings } from '../shared/settings'
// console.log('preload loaded')
// // --------- Expose some API to the Renderer process ---------
// contextBridge.exposeInMainWorld('ipcRenderer', {
//   on(...args: Parameters<typeof ipcRenderer.on>) {
//     const [channel, listener] = args
//     return ipcRenderer.on(channel, (event, ...args) => listener(event, ...args))
//   },
//   off(...args: Parameters<typeof ipcRenderer.off>) {
//     const [channel, ...omit] = args
//     return ipcRenderer.off(channel, ...omit)
//   },
//   send(...args: Parameters<typeof ipcRenderer.send>) {
//     const [channel, ...omit] = args
//     return ipcRenderer.send(channel, ...omit)
//   },
//   invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
//     const [channel, ...omit] = args
//     return ipcRenderer.invoke(channel, ...omit)
//   }

// })
contextBridge.exposeInMainWorld(
  'electronAPI',
  {

    onScanProgress(
      callback: (progress: scanProgressResult) => void
    ): Unsubscribe {
      const listener = (
        _event: IpcRendererEvent,
        progress: scanProgressResult
      ) => {
        callback(progress)
      }
      ipcRenderer.on(IPC_CHANNELS.FILE_SCAN, listener)

      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        ipcRenderer.removeListener(IPC_CHANNELS.FILE_SCAN, listener)
      }
    },
    cancelAtask(taskId: string): Promise<CancelScanResult> {
    return ipcRenderer.invoke(IPC_CHANNELS.CANCEL_SCAN, taskId)
    },
    getScanHistory(): Promise<ScanHistoryRecord[]> {
      return ipcRenderer.invoke(IPC_CHANNELS.SCAN_HISTORY)
    },
    getHistoryTaskDetail(taskId: string): Promise<HistoryTaskDetail | null> {
      return ipcRenderer.invoke(IPC_CHANNELS.HISTORY_DETAIL, taskId)
    },
    getHistoryTaskFiles(taskId: string, page: number, pageSize: number): Promise<HistoryTaskFilesPage> {
      return ipcRenderer.invoke(IPC_CHANNELS.HISTORY_FILES, taskId, page, pageSize)
    },
    showHistoryFile(taskId: string, filePath: string): Promise<{ success: boolean }> {
      return ipcRenderer.invoke(IPC_CHANNELS.HISTORY_SHOW_FILE, taskId, filePath)
    },
    openHistoryRoot(taskId: string): Promise<{ success: boolean }> {
      return ipcRenderer.invoke(IPC_CHANNELS.HISTORY_OPEN_ROOT, taskId)
    },
    clearScanHistory(): Promise<{ deletedRecords: number }> {
      return ipcRenderer.invoke(IPC_CHANNELS.CLEAR_SCAN_HISTORY)
    },
    getSettings(): Promise<AppSettings> {
      return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET)
    },
    updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
      return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch)
    },
    resetSettings(): Promise<AppSettings> {
      return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_RESET)
    },

    getPageList(taskId: string, page: number, size: number) {
      return ipcRenderer.invoke(IPC_CHANNELS.FILE_List, taskId, page, size)
    },
    analyzeScan(taskId: string): Promise<ScanAnalysisResult> {
      return ipcRenderer.invoke(IPC_CHANNELS.ANALYZE_SCAN, taskId)
    },
    getSystemInfo(){
      return ipcRenderer.invoke(
        IPC_CHANNELS.GET_SYSTEM_INFO
      )

    },
    scanDirectory(FilePath:string){

       return ipcRenderer.invoke(
        IPC_CHANNELS.GET_FLIE_INFO,
        FilePath
      )
    },

    createAtask(filePath: string, taskId: string): Promise<scanProgressResult> {
      return ipcRenderer.invoke(
        IPC_CHANNELS.FILE_SCAN,
        filePath,
        taskId
      )
    },
    selectFolder(){

       return ipcRenderer.invoke(
        IPC_CHANNELS.SELECT_FOLDER
      )
    }

  }
)
