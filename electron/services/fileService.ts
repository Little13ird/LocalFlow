import { dialog } from 'electron'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { FileInfo, selectFolderResult } from '../../shared/types'

export async function selectFolder(): Promise<selectFolderResult> {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory']
  })

  if (result.canceled || !result.filePaths[0]) {
    return { success: false }
  }

  return {
    success: true,
    path: result.filePaths[0]
  }
}

export async function getFileInfo(filePath: string): Promise<FileInfo> {
  const stats = await fs.stat(filePath)
  return {
    id: filePath,
    name: path.basename(filePath),
    path: filePath,
    type: stats.isDirectory() ? 'directory' : 'file',
    success: true
  }
}
