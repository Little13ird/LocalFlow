import path from 'node:path'
import {
  normalizeHistoryTaskStatus,
  type HistoryDirectoryUsage,
  type HistoryTaskDetail,
  type HistoryTaskFilesPage,
  type HistoryTypeDistribution
} from '../../shared/types'
import { initDatabase } from './database/sqlite'

interface DetailRow {
  taskId: string
  rootPath: string
  status: string
  createdAt: number
  completedAt: number | null
  fileCount: number
  folderCount: number
  totalBytes: number
  durationMs: number
  errorCount: number
  isPartial: number
  largeFileThresholdBytes: number
  errorMessage: string | null
  errorCode: string | null
  failedPath: string | null
  failedAt: number | null
}

interface AggregateRow {
  key: string
  fileCount: number
  totalBytes: number
}

const MAX_VISIBLE_NAMED_CATEGORIES = 4

const db = initDatabase()

const typeLabels: Record<string, string> = {
  image: '图片',
  video: '视频',
  document: '文档',
  archive: '压缩文件',
  audio: '音频',
  other: '其他'
}

function publicFailureMessage(row: DetailRow) {
  const message = row.errorMessage ?? ''
  const code = row.errorCode?.toUpperCase()
  if (code === 'EACCES' || code === 'EPERM' || /permission|access denied/i.test(message)) {
    return '没有权限访问扫描目录，请检查文件夹权限后重试。'
  }
  if (/SQLITE|database/i.test(message)) {
    return '保存扫描结果时出现异常，请稍后重试。'
  }
  if (/Worker/i.test(message)) {
    return '扫描进程意外中断，请重新扫描。'
  }
  return message ? '扫描过程中出现异常，任务未能完成。' : '扫描任务未能完成。'
}

function getCategories(taskId: string, totalBytes: number): HistoryTypeDistribution[] {
  const rows = db.prepare(`
    SELECT
      CASE
        WHEN LOWER(type) IN ('.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp') THEN 'image'
        WHEN LOWER(type) IN ('.mp4', '.mov', '.mkv', '.avi', '.webm') THEN 'video'
        WHEN LOWER(type) IN ('.pdf', '.doc', '.docx', '.txt', '.md', '.xls', '.xlsx', '.ppt', '.pptx') THEN 'document'
        WHEN LOWER(type) IN ('.zip', '.rar', '.7z', '.tar', '.gz') THEN 'archive'
        WHEN LOWER(type) IN ('.mp3', '.wav', '.flac', '.aac', '.m4a') THEN 'audio'
        ELSE 'other'
      END AS key,
      COUNT(*) AS fileCount,
      COALESCE(SUM(size), 0) AS totalBytes
    FROM files
    WHERE taskId = ?
    GROUP BY key
    ORDER BY totalBytes DESC
  `).all(taskId) as AggregateRow[]

  const namedRows = rows.filter((row) => row.key !== 'other')
  const visibleRows = namedRows.slice(0, MAX_VISIBLE_NAMED_CATEGORIES)
  const collapsedRows = [
    ...namedRows.slice(MAX_VISIBLE_NAMED_CATEGORIES),
    ...rows.filter((row) => row.key === 'other')
  ]
  if (collapsedRows.length > 0) {
    visibleRows.push({
      key: 'other',
      fileCount: collapsedRows.reduce((sum, row) => sum + row.fileCount, 0),
      totalBytes: collapsedRows.reduce((sum, row) => sum + row.totalBytes, 0)
    })
  }

  return visibleRows
    .sort((left, right) => right.totalBytes - left.totalBytes)
    .map((row) => ({
    key: row.key,
    label: typeLabels[row.key] ?? '其他',
    fileCount: row.fileCount,
    totalBytes: row.totalBytes,
    percentage: totalBytes > 0 ? row.totalBytes / totalBytes * 100 : 0
    }))
}

function getDirectories(row: DetailRow): HistoryDirectoryUsage[] {
  const normalizedRoot = row.rootPath.replace(/\\/g, '/').replace(/\/+$/, '')
  const startIndex = normalizedRoot.length + 2
  const rows = db.prepare(`
    WITH relative_files AS (
      SELECT
        CASE
          WHEN LENGTH(REPLACE(path, '\\', '/')) >= ?
            THEN SUBSTR(REPLACE(path, '\\', '/'), ?)
          ELSE name
        END AS relativePath,
        size
      FROM files
      WHERE taskId = ?
    )
    SELECT
      CASE
        WHEN INSTR(relativePath, '/') > 0
          THEN SUBSTR(relativePath, 1, INSTR(relativePath, '/') - 1)
        ELSE '[root]'
      END AS key,
      COUNT(*) AS fileCount,
      COALESCE(SUM(size), 0) AS totalBytes
    FROM relative_files
    GROUP BY key
    ORDER BY totalBytes DESC
    LIMIT 5
  `).all(startIndex, startIndex, row.taskId) as AggregateRow[]

  return rows.map((item) => {
    const name = item.key === '[root]' ? '根目录文件' : item.key
    return {
      name,
      path: item.key === '[root]' ? row.rootPath : path.join(row.rootPath, item.key),
      fileCount: item.fileCount,
      totalBytes: item.totalBytes,
      percentage: row.totalBytes > 0 ? item.totalBytes / row.totalBytes * 100 : 0
    }
  })
}

export function getHistoryTaskDetail(taskId: string): HistoryTaskDetail | null {
  const row = db.prepare(`
    SELECT
      taskId, rootPath, status, createdAt, completedAt,
      fileCount, folderCount, totalBytes, durationMs, errorCount,
      isPartial, largeFileThresholdBytes, errorMessage, errorCode,
      failedPath, failedAt
    FROM scan_tasks
    WHERE taskId = ?
    LIMIT 1
  `).get(taskId) as DetailRow | undefined

  if (!row) return null
  const status = normalizeHistoryTaskStatus(row.status)
  if (!status) return null
  const isSuccess = status === 'success'

  return {
    taskId: row.taskId,
    name: path.basename(row.rootPath) || row.rootPath || '文件夹扫描',
    rootPath: row.rootPath,
    status,
    startedAt: row.createdAt,
    endedAt: row.completedAt ?? row.createdAt,
    durationMs: row.durationMs,
    fileCount: row.fileCount,
    folderCount: row.folderCount,
    totalBytes: row.totalBytes,
    errorCount: row.errorCount,
    isPartial: Boolean(row.isPartial) || !isSuccess,
    errorMessage: status === 'failed' ? publicFailureMessage(row) : undefined,
    errorCode: row.errorCode ?? undefined,
    failedPath: row.failedPath ?? undefined,
    failedAt: row.failedAt ?? undefined,
    categories: isSuccess ? getCategories(row.taskId, row.totalBytes) : [],
    directories: isSuccess ? getDirectories(row) : []
  }
}

export function getHistoryTaskFiles(
  taskId: string,
  page: number,
  pageSize: number
): HistoryTaskFilesPage {
  const task = db.prepare(`
    SELECT status, largeFileThresholdBytes
    FROM scan_tasks
    WHERE taskId = ?
    LIMIT 1
  `).get(taskId) as { status: string; largeFileThresholdBytes: number } | undefined
  const normalizedStatus = task ? normalizeHistoryTaskStatus(task.status) : undefined
  if (!task || normalizedStatus !== 'success') {
    return { items: [], total: 0, page, pageSize }
  }

  const offset = (page - 1) * pageSize
  const items = db.prepare(`
    SELECT id, name, path, size, type, modifyTime
    FROM files
    WHERE taskId = ? AND size >= ?
    ORDER BY size DESC, id ASC
    LIMIT ? OFFSET ?
  `).all(taskId, task.largeFileThresholdBytes, pageSize, offset) as HistoryTaskFilesPage['items']
  const total = db.prepare(`
    SELECT COUNT(*) AS count
    FROM files
    WHERE taskId = ? AND size >= ?
  `).get(taskId, task.largeFileThresholdBytes) as { count: number }

  return { items, total: total.count, page, pageSize }
}

export function isHistoryTaskFile(taskId: string, filePath: string) {
  const row = db.prepare(`
    SELECT 1
    FROM files
    WHERE taskId = ? AND path = ? COLLATE NOCASE
    LIMIT 1
  `).get(taskId, filePath)
  return Boolean(row)
}

export function getHistoryTaskRoot(taskId: string) {
  const row = db.prepare(`
    SELECT rootPath
    FROM scan_tasks
    WHERE taskId = ? AND status != 'running'
    LIMIT 1
  `).get(taskId) as { rootPath: string } | undefined
  return row?.rootPath
}
