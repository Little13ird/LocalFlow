import { initDatabase } from './sqlite'
import path from 'node:path'
import {
  normalizeHistoryTaskStatus,
  type ScanHistoryRecord,
  type ScanHistoryStatus
} from '../../../shared/types'

const db = initDatabase()

const insertScanTask = db.prepare(`
  INSERT INTO scan_tasks(
    taskId, rootPath, status, createdAt, completedAt, cleanupAt,
    fileCount, folderCount, totalBytes, durationMs, isPartial,
    largeFileThresholdBytes, errorCount, errorMessage, errorCode, failedPath, failedAt
  ) VALUES (?, ?, 'running', ?, NULL, NULL, 0, 0, 0, 0, 0, ?, 0, NULL, NULL, NULL, NULL)
`)

const insertScanTaskTransaction = db.transaction((
  taskId: string,
  rootPath: string,
  createdAt: number,
  largeFileThresholdBytes: number
) => insertScanTask.run(taskId, rootPath, createdAt, largeFileThresholdBytes))

export interface ScanTaskStats {
  fileCount: number
  folderCount: number
  totalBytes: number
  durationMs: number
  errorCount: number
}

export interface ScanTaskFailure {
  message: string
  code?: string
  path?: string
}

export function createScanTask(
  taskId: string,
  rootPath: string,
  largeFileThresholdBytes: number
) {
  try {
    insertScanTaskTransaction(taskId, rootPath, Date.now(), largeFileThresholdBytes)
  } catch (error) {
    const failure = error as { code?: string }
    if (failure.code?.startsWith('SQLITE_CONSTRAINT')) {
      const duplicateError = new Error(
        'DUPLICATE_TASK_ID: 扫描任务 ID 已存在'
      ) as NodeJS.ErrnoException
      duplicateError.code = 'DUPLICATE_TASK_ID'
      throw duplicateError
    }
    throw error
  }
}

export function finalizeScanTask(
  taskId: string,
  status: Extract<ScanHistoryStatus, 'completed' | 'cancelled'>,
  stats: ScanTaskStats
) {
  const endedAt = Date.now()
  const result = db.prepare(`
    UPDATE scan_tasks
    SET
      status = ?,
      completedAt = ?,
      cleanupAt = NULL,
      fileCount = ?,
      folderCount = ?,
      totalBytes = ?,
      durationMs = ?,
      isPartial = ?,
      errorCount = ?
    WHERE taskId = ? AND status = 'running'
  `).run(
    status,
    endedAt,
    stats.fileCount,
    stats.folderCount,
    stats.totalBytes,
    stats.durationMs,
    status === 'cancelled' ? 1 : 0,
    stats.errorCount,
    taskId
  )
  if (result.changes !== 1) {
    const error = new Error('扫描任务已结束，不能重复写入完成状态') as NodeJS.ErrnoException
    error.code = 'TASK_NOT_RUNNING'
    throw error
  }

  return getScanHistoryByTaskId(taskId)
}

export function finalizeFailedScanTask(
  taskId: string,
  stats: ScanTaskStats,
  failure: ScanTaskFailure
) {
  const failedAt = Date.now()
  const result = db.prepare(`
    UPDATE scan_tasks
    SET
      status = 'failed',
      completedAt = ?,
      cleanupAt = NULL,
      fileCount = ?,
      folderCount = ?,
      totalBytes = ?,
      durationMs = ?,
      isPartial = 1,
      errorCount = ?,
      errorMessage = ?,
      errorCode = ?,
      failedPath = ?,
      failedAt = ?
    WHERE taskId = ? AND status = 'running'
  `).run(
    failedAt,
    stats.fileCount,
    stats.folderCount,
    stats.totalBytes,
    stats.durationMs,
    stats.errorCount,
    failure.message,
    failure.code ?? null,
    failure.path ?? null,
    failedAt,
    taskId
  )
  if (result.changes !== 1) {
    const error = new Error('扫描任务已结束，不能重复写入失败状态') as NodeJS.ErrnoException
    error.code = 'TASK_NOT_RUNNING'
    throw error
  }
  return getScanHistoryByTaskId(taskId)
}

export function recoverInterruptedScanTasks() {
  const endedAt = Date.now()
  db.prepare(`
    UPDATE scan_tasks
    SET
      status = 'cancelled',
      completedAt = COALESCE(completedAt, ?),
      cleanupAt = NULL,
      fileCount = MAX(
        fileCount,
        (SELECT COUNT(*) FROM files WHERE files.taskId = scan_tasks.taskId)
      ),
      totalBytes = MAX(
        totalBytes,
        (SELECT COALESCE(SUM(size), 0) FROM files WHERE files.taskId = scan_tasks.taskId)
      ),
      durationMs = MAX(durationMs, ? - createdAt),
      isPartial = 1
    WHERE status = 'running'
  `).run(endedAt, endedAt)
}

interface ScanHistoryRow {
  taskId: string
  rootPath: string
  status: string
  createdAt: number
  completedAt: number | null
  fileCount: number
  folderCount: number
  totalBytes: number
  durationMs: number
  isPartial: number
  errorCount: number
  errorMessage: string | null
  errorCode: string | null
  failedPath: string | null
  failedAt: number | null
}

const toHistoryRecord = (row: ScanHistoryRow): ScanHistoryRecord => ({
  id: row.taskId,
  taskId: row.taskId,
  name: path.basename(row.rootPath) || row.rootPath || '文件夹扫描',
  rootPath: row.rootPath,
  status: normalizeHistoryTaskStatus(row.status) === 'success'
    ? 'completed'
    : normalizeHistoryTaskStatus(row.status) === 'cancelled'
      ? 'cancelled'
      : 'failed',
  startedAt: row.createdAt,
  endedAt: row.completedAt ?? row.createdAt,
  durationMs: row.durationMs,
  fileCount: row.fileCount,
  folderCount: row.folderCount,
  totalBytes: row.totalBytes,
  isPartial: Boolean(row.isPartial),
  errorMessage: row.errorMessage ?? undefined,
  errorCode: row.errorCode ?? undefined,
  failedPath: row.failedPath ?? undefined,
  failedAt: row.failedAt ?? undefined
})

export function getScanHistory() {
  const rows = db.prepare(`
    SELECT
      taskId,
      rootPath,
      status,
      createdAt,
      completedAt,
      fileCount,
      folderCount,
      totalBytes,
      durationMs,
      isPartial,
      errorCount,
      errorMessage,
      errorCode,
      failedPath,
      failedAt
    FROM scan_tasks
    WHERE status IN ('completed', 'success', 'cancelled', 'canceled', 'cancel', 'failed', 'error')
    ORDER BY completedAt DESC, createdAt DESC
    LIMIT 20
  `).all() as ScanHistoryRow[]

  return rows.map(toHistoryRecord)
}

export function getScanHistoryByTaskId(taskId: string) {
  const row = db.prepare(`
    SELECT
      taskId,
      rootPath,
      status,
      createdAt,
      completedAt,
      fileCount,
      folderCount,
      totalBytes,
      durationMs,
      isPartial,
      errorCount,
      errorMessage,
      errorCode,
      failedPath,
      failedAt
    FROM scan_tasks
    WHERE taskId = ?
      AND status IN ('completed', 'success', 'cancelled', 'canceled', 'cancel', 'failed', 'error')
    LIMIT 1
  `).get(taskId) as ScanHistoryRow | undefined

  return row ? toHistoryRecord(row) : undefined
}

export function getTaskLargeFileThreshold(taskId: string) {
  const row = db.prepare(`
    SELECT largeFileThresholdBytes
    FROM scan_tasks
    WHERE taskId = ?
    LIMIT 1
  `).get(taskId) as { largeFileThresholdBytes: number } | undefined
  return row?.largeFileThresholdBytes
}

export function trimScanHistory(limit: number) {
  const taskIds = db.prepare(`
    SELECT taskId
    FROM scan_tasks
    WHERE status IN ('completed', 'success', 'cancelled', 'canceled', 'cancel', 'failed', 'error')
    ORDER BY completedAt DESC, createdAt DESC
    LIMIT -1 OFFSET ?
  `).all(limit) as Array<{ taskId: string }>
  if (taskIds.length === 0) return 0

  const remove = db.transaction((ids: string[]) => {
    const removeFiles = db.prepare('DELETE FROM files WHERE taskId = ?')
    const removeTask = db.prepare(`
      DELETE FROM scan_tasks
      WHERE taskId = ?
        AND status IN ('completed', 'success', 'cancelled', 'canceled', 'cancel', 'failed', 'error')
    `)
    let removed = 0
    for (const id of ids) {
      removeFiles.run(id)
      removed += removeTask.run(id).changes
    }
    return removed
  })

  return remove(taskIds.map((item) => item.taskId))
}

export function clearScanHistory() {
  const clear = db.transaction(() => {
    db.prepare(`
      DELETE FROM files
      WHERE taskId IN (
        SELECT taskId
        FROM scan_tasks
        WHERE status IN ('completed', 'success', 'cancelled', 'canceled', 'cancel', 'failed', 'error')
      )
    `).run()
    return db.prepare(`
      DELETE FROM scan_tasks
      WHERE status IN ('completed', 'success', 'cancelled', 'canceled', 'cancel', 'failed', 'error')
    `).run().changes
  })

  return { deletedRecords: clear() }
}
