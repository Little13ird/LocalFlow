/// <reference types="vite/client" />

import type {
  CancelScanResult,
  ScanAnalysisResult,
  HistoryTaskDetail,
  HistoryTaskFilesPage,
  ScanHistoryRecord,
  SystemInfo,
  Unsubscribe,
  scanProgressResult,
  selectFolderResult
} from '../shared/types'
import type { AppSettings } from '../shared/settings'


declare global {

  interface Window {

    electronAPI: {

      getSystemInfo(): Promise<SystemInfo>
      createAtask(filePath: string, taskId: string): Promise<scanProgressResult>
      onScanProgress(
        callback:(data:scanProgressResult)=>void
        ):Unsubscribe
      // scanDirectory(filePath: string): Promise<FileInfo>
      cancelAtask(taskId: string): Promise<CancelScanResult>
      getScanHistory(): Promise<ScanHistoryRecord[]>
      getHistoryTaskDetail(taskId: string): Promise<HistoryTaskDetail | null>
      getHistoryTaskFiles(taskId: string, page: number, pageSize: number): Promise<HistoryTaskFilesPage>
      showHistoryFile(taskId: string, filePath: string): Promise<{ success: boolean }>
      openHistoryRoot(taskId: string): Promise<{ success: boolean }>
      clearScanHistory(): Promise<{ deletedRecords: number }>
      getSettings(): Promise<AppSettings>
      updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>
      resetSettings(): Promise<AppSettings>
      getPageList(taskId: string, page: number, size: number)
      analyzeScan(taskId: string): Promise<ScanAnalysisResult>
      selectFolder(): Promise<selectFolderResult>

    }

  }

}


export {}
