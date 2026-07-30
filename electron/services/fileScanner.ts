import fs from 'node:fs/promises'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import Database from 'better-sqlite3'
import type {
  FileChangeState,
  FileInsert,
  ScanPerformanceStats,
  ScanPhase
} from '../../shared/types'
import type { ScanWorkerProgress } from '../../shared/scanWorker'
import type { ScanTaskOptions } from '../../shared/settings'
import { calculateFileHash } from './fileHash'
import { toScanRootError } from './scanRootValidator'

const BATCH_SIZE = 500
const MAX_BACKLOG_BATCHES = 4
const DIRECTORY_CONCURRENCY = 8
const STAT_CONCURRENCY = 16
const HASH_CONCURRENCY = 4
const PROGRESS_INTERVAL_MS = 150
const RECENT_FILE_LIMIT = 20

interface ScanFilesOptions {
  rootPath: string
  taskId: string
  databasePath: string
  options: Readonly<ScanTaskOptions>
  signal: AbortSignal
  isCancelled: () => boolean
  onProgress: (progress: ScanWorkerProgress) => void
}

interface StoredFileSnapshot extends FileInsert {
  id: number
}

interface CurrentFileRow extends FileInsert {
  id: number
}

interface HashUpdate {
  id: number
  hash?: string
  changeState?: FileChangeState
  failed: boolean
  size: number
}

class BoundedBatchQueue<T> {
  private readonly batches: T[][] = []
  private readonly itemWaiters: Array<() => void> = []
  private readonly spaceWaiters: Array<() => void> = []
  private closed = false
  private failure: Error | null = null
  maxBacklog = 0

  constructor(private readonly capacity: number) {}

  async enqueue(batch: T[]) {
    while (!this.closed && !this.failure && this.batches.length >= this.capacity) {
      await new Promise<void>((resolve) => this.spaceWaiters.push(resolve))
    }
    if (this.failure) throw this.failure
    if (this.closed) throw new Error('Cannot enqueue into a closed batch queue')
    this.batches.push(batch)
    this.maxBacklog = Math.max(this.maxBacklog, this.batches.length)
    this.itemWaiters.shift()?.()
  }

  async dequeue(): Promise<T[] | null> {
    while (this.batches.length === 0) {
      if (this.failure) throw this.failure
      if (this.closed) return null
      await new Promise<void>((resolve) => this.itemWaiters.push(resolve))
    }
    const batch = this.batches.shift()!
    this.spaceWaiters.shift()?.()
    return batch
  }

  close() {
    this.closed = true
    this.wakeAll()
  }

  fail(error: unknown) {
    this.failure = error instanceof Error ? error : new Error('Batch writer failed')
    this.wakeAll()
  }

  private wakeAll() {
    for (const wake of this.itemWaiters.splice(0)) wake()
    for (const wake of this.spaceWaiters.splice(0)) wake()
  }
}

async function forEachWithConcurrency<T>(
  values: T[],
  concurrency: number,
  callback: (value: T) => Promise<void>
) {
  let cursor = 0
  const workerCount = Math.min(concurrency, values.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < values.length) {
      const index = cursor++
      await callback(values[index])
    }
  })
  await Promise.all(workers)
}

const roundMetric = (value: number) => Math.round(value * 100) / 100

export async function scanFiles(options: ScanFilesOptions): Promise<ScanWorkerProgress> {
  const startedAt = performance.now()
  const database = new Database(options.databasePath)
  database.pragma('journal_mode = WAL')
  database.pragma('synchronous = NORMAL')
  database.pragma('busy_timeout = 5000')

  const insertStatement = database.prepare(`
    INSERT INTO files (
      taskId, name, path, size, type, modifyTime, scanTime, hash, changeState
    ) VALUES (
      @taskId, @name, @path, @size, @type, @modifyTime, @scanTime, @hash, @changeState
    )
  `)
  const insertBatch = database.transaction((files: FileInsert[]) => {
    for (const file of files) insertStatement.run(file)
  })
  const currentFilesStatement = database.prepare(`
    SELECT id, taskId, name, path, size, type, modifyTime, scanTime, hash, changeState
    FROM files
    WHERE taskId = ? AND id > ?
    ORDER BY id
    LIMIT ?
  `)
  const latestCompletedFileStatement = database.prepare(`
    SELECT
      f.id, f.taskId, f.name, f.path, f.size, f.type,
      f.modifyTime, f.scanTime, f.hash, f.changeState
    FROM files AS f
    INNER JOIN scan_tasks AS task ON task.taskId = f.taskId
    WHERE f.path = ? COLLATE NOCASE
      AND task.status = 'completed'
    ORDER BY task.completedAt DESC, f.scanTime DESC
    LIMIT 1
  `)
  const updateHashStatement = database.prepare(`
    UPDATE files
    SET hash = ?, changeState = ?
    WHERE id = ? AND taskId = ?
  `)
  const deleteFileStatement = database.prepare(`
    DELETE FROM files
    WHERE id = ? AND taskId = ?
  `)
  const applyHashBatch = database.transaction((updates: HashUpdate[]) => {
    for (const update of updates) {
      if (update.failed) {
        deleteFileStatement.run(update.id, options.taskId)
      } else {
        updateHashStatement.run(
          update.hash,
          update.changeState,
          update.id,
          options.taskId
        )
      }
    }
  })

  const metrics: ScanPerformanceStats = {
    elapsedMs: 0,
    readdirMs: 0,
    statMs: 0,
    databaseReadMs: 0,
    databaseWriteMs: 0,
    hashMs: 0,
    ipcMs: 0,
    fileCount: 0,
    directoryCount: 0,
    filesPerSecond: 0,
    batchWriteMs: [],
    maxBacklogBatches: 0
  }
  const state = {
    scannedCount: 0,
    successCount: 0,
    errorCount: 0,
    folderCount: 0,
    totalBytes: 0,
    recentFiles: [] as FileInsert[],
    phase: 'metadata' as ScanPhase,
    heartbeatAt: Date.now(),
    currentFile: undefined as string | undefined,
    currentFileSize: undefined as number | undefined,
    hashedFiles: 0,
    hashBytesRead: 0
  }
  const batchQueue = new BoundedBatchQueue<FileInsert>(MAX_BACKLOG_BATCHES)
  let pendingBatch: FileInsert[] = []
  let lastProgressAt = 0

  const snapshot = (): ScanWorkerProgress => {
    const elapsedMs = performance.now() - startedAt
    return {
      taskId: options.taskId,
      ...state,
      recentFiles: [...state.recentFiles],
      performance: {
        ...metrics,
        elapsedMs: roundMetric(elapsedMs),
        readdirMs: roundMetric(metrics.readdirMs),
        statMs: roundMetric(metrics.statMs),
        databaseReadMs: roundMetric(metrics.databaseReadMs),
        databaseWriteMs: roundMetric(metrics.databaseWriteMs),
        hashMs: roundMetric(metrics.hashMs),
        fileCount: state.successCount,
        directoryCount: state.folderCount,
        filesPerSecond: elapsedMs > 0
          ? roundMetric(state.successCount / (elapsedMs / 1000))
          : 0,
        batchWriteMs: [...metrics.batchWriteMs],
        maxBacklogBatches: Math.max(metrics.maxBacklogBatches, batchQueue.maxBacklog)
      }
    }
  }

  const emitProgress = (force = false) => {
    const now = performance.now()
    if (!force && now - lastProgressAt < PROGRESS_INTERVAL_MS) return
    lastProgressAt = now
    options.onProgress(snapshot())
  }
  const heartbeat = setInterval(() => {
    state.heartbeatAt = Date.now()
    options.onProgress(snapshot())
  }, 1000)

  const writer = (async () => {
    while (true) {
      const batch = await batchQueue.dequeue()
      if (!batch) return
      const writeStartedAt = performance.now()
      insertBatch(batch)
      const duration = performance.now() - writeStartedAt
      metrics.databaseWriteMs += duration
      metrics.batchWriteMs.push(roundMetric(duration))
      emitProgress()
    }
  })().catch((error: unknown) => {
    batchQueue.fail(error)
    throw error
  })

  const flushPendingBatch = async () => {
    if (pendingBatch.length === 0) return
    const batch = pendingBatch
    pendingBatch = []
    await batchQueue.enqueue(batch)
  }

  const enqueueFile = async (file: FileInsert) => {
    pendingBatch.push(file)
    if (pendingBatch.length >= BATCH_SIZE) await flushPendingBatch()
  }

  try {
    const directoryQueue = [options.rootPath]

    while (directoryQueue.length > 0 && !options.isCancelled()) {
      const directories = directoryQueue.splice(0, DIRECTORY_CONCURRENCY)
      const directoryResults = await Promise.all(directories.map(async (directory) => {
        const readdirStartedAt = performance.now()
        try {
          const entries = await fs.readdir(directory, { withFileTypes: true })
          metrics.readdirMs += performance.now() - readdirStartedAt
          return { directory, entries }
        } catch (error) {
          metrics.readdirMs += performance.now() - readdirStartedAt
          if (directory === options.rootPath && state.folderCount === 0) {
            throw toScanRootError(error, options.rootPath)
          }
          state.scannedCount += 1
          state.errorCount += 1
          emitProgress()
          return null
        }
      }))

      const fileEntries: Array<{ name: string; fullPath: string }> = []
      for (const result of directoryResults) {
        if (!result) continue
        state.folderCount += 1
        metrics.directoryCount = state.folderCount
        for (const entry of result.entries) {
          if (entry.isSymbolicLink() && options.options.skipSymbolicLinks) continue
          const fullPath = path.join(result.directory, entry.name)
          if (entry.isDirectory()) {
            directoryQueue.push(fullPath)
          } else {
            fileEntries.push({ name: entry.name, fullPath })
          }
        }
      }

      await forEachWithConcurrency(fileEntries, STAT_CONCURRENCY, async (entry) => {
        if (options.isCancelled()) return
        const statStartedAt = performance.now()
        try {
          const stats = await fs.stat(entry.fullPath)
          metrics.statMs += performance.now() - statStartedAt
          const file: FileInsert = {
            taskId: options.taskId,
            name: entry.name,
            path: entry.fullPath,
            size: stats.size,
            type: path.extname(entry.fullPath).toLowerCase(),
            scanTime: Date.now(),
            modifyTime: Math.trunc(stats.mtimeMs),
            hash: '',
            changeState: 'new'
          }
          state.scannedCount += 1
          state.successCount += 1
          state.totalBytes += file.size
          state.recentFiles.push(file)
          if (state.recentFiles.length > RECENT_FILE_LIMIT) state.recentFiles.shift()
          await enqueueFile(file)
        } catch {
          metrics.statMs += performance.now() - statStartedAt
          state.scannedCount += 1
          state.errorCount += 1
        }
        emitProgress()
      })
    }

    await flushPendingBatch()
    batchQueue.close()
    await writer

    // Hash and content I/O are intentionally deferred until metadata discovery
    // and its bounded database queue have completed.
    if (!options.isCancelled()) {
      state.phase = 'hash'
      emitProgress(true)
      let cursor = 0
      while (!options.isCancelled()) {
        const readStartedAt = performance.now()
        const rows = currentFilesStatement.all(
          options.taskId,
          cursor,
          BATCH_SIZE
        ) as CurrentFileRow[]
        metrics.databaseReadMs += performance.now() - readStartedAt
        if (rows.length === 0) break
        cursor = rows[rows.length - 1].id

        const updates: HashUpdate[] = []
        await forEachWithConcurrency(rows, HASH_CONCURRENCY, async (file) => {
          if (options.isCancelled()) return
          state.currentFile = file.path
          state.currentFileSize = file.size
          let fileBytesRead = 0
          const hashStartedAt = performance.now()
          try {
            const hash = await calculateFileHash(file.path, {
              signal: options.signal,
              onProgress: (bytesRead) => {
                state.hashBytesRead += Math.max(0, bytesRead - fileBytesRead)
                fileBytesRead = bytesRead
                state.currentFile = file.path
                state.currentFileSize = file.size
                emitProgress()
              }
            })
            state.hashedFiles += 1

            const lookupStartedAt = performance.now()
            const previous = latestCompletedFileStatement.get(
              file.path
            ) as StoredFileSnapshot | undefined
            metrics.databaseReadMs += performance.now() - lookupStartedAt

            const metadataMatches = Boolean(
              previous
              && previous.size === file.size
              && previous.modifyTime === file.modifyTime
              && previous.type.toLowerCase() === file.type.toLowerCase()
            )
            let changeState: FileChangeState = 'new'
            if (previous && metadataMatches) {
              changeState = previous.hash
                ? previous.hash === hash ? 'unchanged' : 'modified'
                : 'baseline'
            } else if (previous) {
              changeState = 'modified'
            }
            updates.push({
              id: file.id,
              hash,
              changeState,
              failed: false,
              size: file.size
            })
          } catch {
            if (options.signal.aborted || options.isCancelled()) return
            updates.push({
              id: file.id,
              failed: true,
              size: file.size
            })
          } finally {
            metrics.hashMs += performance.now() - hashStartedAt
          }
        })

        if (updates.length > 0) {
          const writeStartedAt = performance.now()
          applyHashBatch(updates)
          const duration = performance.now() - writeStartedAt
          metrics.databaseWriteMs += duration
          metrics.batchWriteMs.push(roundMetric(duration))
          for (const update of updates) {
            if (!update.failed) continue
            state.successCount -= 1
            state.errorCount += 1
            state.totalBytes -= update.size
          }
        }
        emitProgress()
      }
    }

    state.phase = 'finalizing'
    state.currentFile = undefined
    state.currentFileSize = undefined
    metrics.fileCount = state.successCount
    metrics.directoryCount = state.folderCount
    metrics.maxBacklogBatches = batchQueue.maxBacklog
    emitProgress(true)
    return snapshot()
  } finally {
    clearInterval(heartbeat)
    batchQueue.close()
    await writer.catch(() => undefined)
    database.close()
  }
}
