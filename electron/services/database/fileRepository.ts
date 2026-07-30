import { initDatabase } from './sqlite'
import type { FileInsert } from '../../../shared/types'

export type { FileChangeState, FileInsert } from '../../../shared/types'

const db = initDatabase()

export interface FileAggregate {
  totalFiles: number
  totalSize: number
}

export interface ExtensionAggregate {
  extension: string
  count: number
  size: number
}

export interface DuplicateAggregate {
  name: string
  size: number
  count: number
}

export interface ConditionAggregate {
  count: number
  size: number
}

export interface StoredFileSnapshot extends FileInsert {
  id: number
  scanTime: number
}

const insertStatement = db.prepare(`
 INSERT INTO files
 (
  taskId,
  name,
  path,
  size,
  type,
  modifyTime,
  scanTime,
  hash,
  changeState
 )
 VALUES
 (
  @taskId,
  @name,
  @path,
  @size,
  @type,
  @modifyTime,
  @scanTime,
  @hash,
  @changeState
 )
`)

const insertMany = db.transaction((files: FileInsert[]) => {
  for (const file of files) insertStatement.run(file)
})

const latestCompletedFileStatement = db.prepare(`
  SELECT
    f.id,
    f.taskId,
    f.name,
    f.path,
    f.size,
    f.type,
    f.modifyTime,
    f.scanTime,
    f.hash,
    f.changeState
  FROM files AS f
  INNER JOIN scan_tasks AS task ON task.taskId = f.taskId
  WHERE f.path = ? COLLATE NOCASE
    AND task.status = 'completed'
  ORDER BY task.completedAt DESC, f.scanTime DESC
  LIMIT 1
`)

// 单批只使用一个预编译语句、一个事务和一次提交。
export function insertFile(files: FileInsert[]) {
  if (files.length > 0) insertMany(files)
}

export function findLatestCompletedFile(path: string) {
  return latestCompletedFileStatement.get(path) as StoredFileSnapshot | undefined
}

// 查询数据
export function getFiles(taskId:string,page: number, size: number){
 const offset = (page - 1) * size
 const list = db.prepare(`
    SELECT *
    FROM files
    WHERE taskId = ?
    ORDER BY scanTime DESC
    LIMIT ?
    OFFSET ?
 `)
 .all(taskId, size,offset)

 const total = db.prepare(`
    SELECT COUNT(*) as count
    FROM files
     WHERE taskId = ?
 `)
 .get(taskId) as {count:number}


 return {
    list,
    total: total.count
 }

}

export function getFileAggregates(taskId: string, largeFileThresholdBytes: number) {
  const totals = db.prepare(`
    SELECT
      COUNT(*) AS totalFiles,
      COALESCE(SUM(size), 0) AS totalSize
    FROM files
    WHERE taskId = ?
  `).get(taskId) as FileAggregate

  const extensions = db.prepare(`
    SELECT
      LOWER(COALESCE(NULLIF(type, ''), '[none]')) AS extension,
      COUNT(*) AS count,
      COALESCE(SUM(size), 0) AS size
    FROM files
    WHERE taskId = ?
    GROUP BY LOWER(COALESCE(NULLIF(type, ''), '[none]'))
    ORDER BY size DESC
  `).all(taskId) as ExtensionAggregate[]

  const duplicates = db.prepare(`
    SELECT
      name,
      size,
      COUNT(*) AS count
    FROM files
    WHERE taskId = ?
    GROUP BY LOWER(name), size
    HAVING COUNT(*) > 1
    ORDER BY (COUNT(*) - 1) * size DESC
    LIMIT 100
  `).all(taskId) as DuplicateAggregate[]

  const largeFiles = db.prepare(`
    SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS size
    FROM files
    WHERE taskId = ? AND size >= ?
  `).get(taskId, largeFileThresholdBytes) as ConditionAggregate

  const staleFiles = db.prepare(`
    SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS size
    FROM files
    WHERE taskId = ? AND modifyTime < ?
  `).get(taskId, Date.now() - 365 * 24 * 60 * 60 * 1000) as ConditionAggregate

  return {
    totals,
    extensions,
    duplicates,
    largeFiles,
    staleFiles
  }
}
// 清理数据
export function deleteTaskFiles(taskId: string) {
  const stmt = db.prepare(`
    DELETE FROM files
    WHERE taskId = ?
  `)

  return stmt.run(taskId)

}
