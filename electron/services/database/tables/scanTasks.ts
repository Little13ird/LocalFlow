export const createScanTasksTable = `CREATE TABLE IF NOT EXISTS scan_tasks(
  taskId TEXT PRIMARY KEY,
  rootPath TEXT NOT NULL,
  status TEXT NOT NULL,
  createdAt INTEGER NOT NULL,
  completedAt INTEGER,
  cleanupAt INTEGER,
  fileCount INTEGER NOT NULL DEFAULT 0,
  folderCount INTEGER NOT NULL DEFAULT 0,
  totalBytes INTEGER NOT NULL DEFAULT 0,
  durationMs INTEGER NOT NULL DEFAULT 0,
  isPartial INTEGER NOT NULL DEFAULT 0,
  largeFileThresholdBytes INTEGER NOT NULL DEFAULT 104857600,
  errorCount INTEGER NOT NULL DEFAULT 0,
  errorMessage TEXT,
  errorCode TEXT,
  failedPath TEXT,
  failedAt INTEGER
)`
