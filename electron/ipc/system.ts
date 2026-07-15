import {
 ipcMain
} from 'electron'


import {
 IPC_CHANNELS
} from '../../shared/ipc'


import {
 getSystemInfo,
    getFileInfo
} from '../services/systemService'


export function registerSystemIPC(){

 ipcMain.handle(
   
   IPC_CHANNELS.GET_SYSTEM_INFO,

   ()=>{

     return getSystemInfo()

   }

 )

}

export function registerFileIPC(){
ipcMain.handle(
    IPC_CHANNELS.GET_FLIE_INFO,
    (_event, filePath: string) => {
        return getFileInfo(filePath);
    }
)
}
