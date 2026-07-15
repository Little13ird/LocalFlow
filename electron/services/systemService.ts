import { app } from 'electron'

import type {
  SystemInfo,
    FileInfo
} from '../../shared/types'


export function getSystemInfo():SystemInfo{

  return {

    platform:
      process.platform,

    electronVersion:
      process.versions.electron,

    userPath:
      app.getPath('userData')

  }

}
export function getFileInfo(filePath:string):FileInfo{
    return {
        name: filePath.split('/').pop() || '', 
        path: filePath,
        size: 0,
        type: 'unknown' 
    }
}