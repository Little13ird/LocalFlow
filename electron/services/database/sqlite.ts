import { app } from 'electron'
import path from 'node:path'
import Database from 'better-sqlite3'
import { createFilesTable } from './tables/files'
import { createScanTasksTable } from './tables/scanTasks'

let db: Database.Database | null = null

export function initDatabase() {
  if (db) return db

  const dbPath = path.join(app.getPath('userData'), 'app.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('busy_timeout = 5000')
  db.exec(createFilesTable)
  db.exec(createScanTasksTable)

  const columns = db
    .prepare('PRAGMA table_info(files)')
    .all() as Array<{ name: string }>

  // CREATE TABLE IF NOT EXISTS does not add columns to an existing table.
  if (!columns.some((column) => column.name === 'scanTime')) {
    db.exec('ALTER TABLE files ADD COLUMN scanTime INTEGER')
  }
  if (!columns.some((column) => column.name === 'hash')) {
    db.exec('ALTER TABLE files ADD COLUMN hash TEXT')
  }
  if (!columns.some((column) => column.name === 'changeState')) {
    db.exec('ALTER TABLE files ADD COLUMN changeState TEXT')
  }

  const taskColumns = db
    .prepare('PRAGMA table_info(scan_tasks)')
    .all() as Array<{ name: string }>
  const taskColumnMigrations = [
    ['fileCount', 'INTEGER NOT NULL DEFAULT 0'],
    ['folderCount', 'INTEGER NOT NULL DEFAULT 0'],
    ['totalBytes', 'INTEGER NOT NULL DEFAULT 0'],
    ['durationMs', 'INTEGER NOT NULL DEFAULT 0'],
    ['isPartial', 'INTEGER NOT NULL DEFAULT 0'],
    ['largeFileThresholdBytes', 'INTEGER NOT NULL DEFAULT 104857600'],
    ['errorCount', 'INTEGER NOT NULL DEFAULT 0'],
    ['errorMessage', 'TEXT'],
    ['errorCode', 'TEXT'],
    ['failedPath', 'TEXT'],
    ['failedAt', 'INTEGER']
  ] as const

  for (const [name, definition] of taskColumnMigrations) {
    if (!taskColumns.some((column) => column.name === name)) {
      db.exec(`ALTER TABLE scan_tasks ADD COLUMN ${name} ${definition}`)
    }
  }

  db.exec(`
    UPDATE files
    SET scanTime = COALESCE(scanTime, modifyTime, 0)
    WHERE scanTime IS NULL;

    CREATE INDEX IF NOT EXISTS idx_files_task_scan_time
    ON files(taskId, scanTime DESC);

    CREATE INDEX IF NOT EXISTS idx_files_path_task
    ON files(path COLLATE NOCASE, taskId);

    CREATE INDEX IF NOT EXISTS idx_scan_tasks_status_cleanup
    ON scan_tasks(status, cleanupAt);

    UPDATE scan_tasks
    SET status = 'cancelled', cleanupAt = NULL, isPartial = 1
    WHERE status = 'canceled';

    INSERT OR IGNORE INTO scan_tasks(
      taskId, rootPath, status, createdAt, completedAt, cleanupAt,
      fileCount, folderCount, totalBytes, durationMs, isPartial,
      largeFileThresholdBytes
    )
    SELECT
      taskId,
      '',
      'completed',
      COALESCE(MIN(scanTime), 0),
      COALESCE(MAX(scanTime), 0),
      NULL,
      COUNT(*),
      0,
      COALESCE(SUM(size), 0),
      MAX(0, COALESCE(MAX(scanTime), 0) - COALESCE(MIN(scanTime), 0)),
      0,
      104857600
    FROM files
    WHERE taskId IS NOT NULL
    GROUP BY taskId;

    UPDATE scan_tasks
    SET
      fileCount = CASE
        WHEN fileCount = 0 THEN (
          SELECT COUNT(*) FROM files WHERE files.taskId = scan_tasks.taskId
        )
        ELSE fileCount
      END,
      totalBytes = CASE
        WHEN totalBytes = 0 THEN (
          SELECT COALESCE(SUM(size), 0) FROM files WHERE files.taskId = scan_tasks.taskId
        )
        ELSE totalBytes
      END,
      durationMs = CASE
        WHEN durationMs = 0 THEN MAX(0, COALESCE(completedAt, createdAt) - createdAt)
        ELSE durationMs
      END
    WHERE status IN ('completed', 'cancelled');
  `)

  console.log('Database initialized:', dbPath)
  return db
}
