export type FileChangeState = 'new' | 'baseline' | 'unchanged' | 'modified'
export type Unsubscribe = () => void
export type ScanPhase = 'metadata' | 'hash' | 'finalizing'

export interface FileInsert {
  taskId: string
  name: string
  path: string
  size: number
  type: string
  scanTime: number
  modifyTime: number
  hash: string
  changeState: FileChangeState
}

export interface ScanPerformanceStats {
  elapsedMs: number
  readdirMs: number
  statMs: number
  databaseReadMs: number
  databaseWriteMs: number
  hashMs: number
  ipcMs: number
  fileCount: number
  directoryCount: number
  filesPerSecond: number
  batchWriteMs: number[]
  maxBacklogBatches: number
}

export interface SystemInfo {

  platform:string
  electronVersion:string
  appVersion:string
  userPath:string
}

export interface FileInfo {

  id: string
 name:string

 path:string

 type:'file'|'directory'
  success:boolean

}

export interface selectFolderResult {

  success:boolean,
 path?:string
}

export interface cancelScanResult {
  success:boolean,
  message?:string,
  id:string // 是哪个进程取消了
}

export interface scanProgressResult {
  progress: number
  status: 'running'|'completed'|'canceled'|'failed'
  taskId: string
  cancel: boolean,
  sendCount: number,
  startedAt: number,
  scannedCount: number, //扫描发现多少文件
  folderCount: number,
  totalBytes: number,

  successCount:number, //成功处理多少文件

  errorCount:number, //失败多少文件

  files: FileInsert[] //仅保留少量最近文件，完整结果通过数据库分页读取
  phase: ScanPhase
  heartbeatAt: number
  currentFile?: string
  currentFileSize?: number
  hashedFiles: number
  hashBytesRead: number
  performance?: ScanPerformanceStats
}

export type ScanHistoryStatus = 'completed' | 'cancelled' | 'failed'

export interface ScanHistoryRecord {
  id: string
  taskId: string
  name: string
  rootPath: string
  status: ScanHistoryStatus
  startedAt: number
  endedAt: number
  durationMs: number
  fileCount: number
  folderCount: number
  totalBytes: number
  isPartial: boolean
  errorMessage?: string
  errorCode?: string
  failedPath?: string
  failedAt?: number
}

export type HistoryTaskStatus = 'success' | 'cancelled' | 'failed'

export function normalizeHistoryTaskStatus(status: string): HistoryTaskStatus | null {
  const normalized = status.toLowerCase()
  if (normalized === 'completed' || normalized === 'success') return 'success'
  if (normalized === 'cancelled' || normalized === 'canceled' || normalized === 'cancel') {
    return 'cancelled'
  }
  if (normalized === 'failed' || normalized === 'error') return 'failed'
  return null
}

export interface HistoryTypeDistribution {
  key: string
  label: string
  fileCount: number
  totalBytes: number
  percentage: number
}

export interface HistoryDirectoryUsage {
  name: string
  path: string
  fileCount: number
  totalBytes: number
  percentage: number
}

export interface HistoryTaskDetail {
  taskId: string
  name: string
  rootPath: string
  status: HistoryTaskStatus
  startedAt: number
  endedAt: number
  durationMs: number
  fileCount: number
  folderCount: number
  totalBytes: number
  errorCount: number
  isPartial: boolean
  errorMessage?: string
  errorCode?: string
  failedPath?: string
  failedAt?: number
  categories: HistoryTypeDistribution[]
  directories: HistoryDirectoryUsage[]
}

export interface HistoryTaskFile {
  id: number
  name: string
  path: string
  size: number
  type: string
  modifyTime: number
}

export interface HistoryTaskFilesPage {
  items: HistoryTaskFile[]
  total: number
  page: number
  pageSize: number
}

export interface CancelScanResult {
  success: boolean
  status: 'cancelled' | 'not-found'
  taskId: string
  task?: scanProgressResult
  historyRecord?: ScanHistoryRecord
  historySaveFailed?: boolean
  message?: string
}

export interface ScanCategoryStat {
  key: string
  label: string
  count: number
  size: number
  percentage: number
}

export interface ScanInsight {
  type: 'duplicate' | 'large' | 'stale' | 'structure' | 'healthy'
  title: string
  description: string
  value: string
}

export interface ScanAnalysisResult {
  taskId: string
  generatedAt: number
  summary: string
  totalFiles: number
  totalSize: number
  duplicateFiles: number
  reclaimableSize: number
  largeFiles: number
  staleFiles: number
  categories: ScanCategoryStat[]
  insights: ScanInsight[]
  recommendations: string[]
}


export interface scanFile {
  path: string,
  taskId: string,
  cancel: boolean,
  status: string,
  scannedCount: number,
  successCount: number,
  errorCount: number,
}
