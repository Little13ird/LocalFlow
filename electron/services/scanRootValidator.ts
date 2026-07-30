import fs from 'node:fs/promises'
import path from 'node:path'

export type ScanRootErrorCode =
  | 'INVALID_ROOT_PATH'
  | 'ROOT_NOT_FOUND'
  | 'ROOT_NOT_DIRECTORY'
  | 'ROOT_PERMISSION_DENIED'
  | 'ROOT_UNREADABLE'

export class ScanRootError extends Error {
  readonly code: ScanRootErrorCode
  readonly path?: string

  constructor(code: ScanRootErrorCode, message: string, failedPath?: string) {
    super(message)
    this.name = 'ScanRootError'
    this.code = code
    this.path = failedPath
  }
}

export function normalizeScanRoot(rootPath: string) {
  if (typeof rootPath !== 'string' || rootPath.trim().length === 0) {
    throw new ScanRootError('INVALID_ROOT_PATH', '请选择有效的扫描文件夹')
  }
  if (!path.isAbsolute(rootPath)) {
    throw new ScanRootError('INVALID_ROOT_PATH', '扫描路径必须是绝对路径', rootPath)
  }

  const normalizedPath = path.normalize(rootPath)
  if (!path.isAbsolute(normalizedPath)) {
    throw new ScanRootError('INVALID_ROOT_PATH', '扫描路径无效', rootPath)
  }
  return normalizedPath
}

export function toScanRootError(error: unknown, rootPath: string) {
  if (error instanceof ScanRootError) return error
  const failure = error as NodeJS.ErrnoException
  if (failure.code === 'ENOENT') {
    return new ScanRootError('ROOT_NOT_FOUND', '扫描文件夹不存在或已被移动', rootPath)
  }
  if (failure.code === 'EACCES' || failure.code === 'EPERM') {
    return new ScanRootError('ROOT_PERMISSION_DENIED', '没有权限读取该文件夹', rootPath)
  }
  return new ScanRootError('ROOT_UNREADABLE', '扫描文件夹当前无法读取', rootPath)
}

export async function validateScanRoot(rootPath: string) {
  const normalizedPath = normalizeScanRoot(rootPath)
  try {
    const stats = await fs.stat(normalizedPath)
    if (!stats.isDirectory()) {
      throw new ScanRootError(
        'ROOT_NOT_DIRECTORY',
        '所选路径不是文件夹',
        normalizedPath
      )
    }

    const directory = await fs.opendir(normalizedPath)
    await directory.close()
    return normalizedPath
  } catch (error) {
    throw toScanRootError(error, normalizedPath)
  }
}
