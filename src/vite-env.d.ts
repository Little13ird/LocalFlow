import type { SystemInfo, FileInfo } from '../shared/types'


declare global {

  interface Window {

    electronAPI: {

      getSystemInfo(): Promise<SystemInfo>
      getFileInfo(filePath: string): Promise<FileInfo>

    }

  }

}


export {}