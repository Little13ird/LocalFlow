import { app } from 'electron'

import type {
  SystemInfo
} from '../../shared/types'


export function getSystemInfo():SystemInfo{

  return {

    platform:
      process.platform,

    electronVersion:
      process.versions.electron,

    appVersion:
      app.getVersion(),

    userPath:
      app.getPath('userData')

  }

}
