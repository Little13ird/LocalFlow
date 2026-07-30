import {
 ipcMain
} from 'electron'


import {
 IPC_CHANNELS
} from '../../shared/ipc'


import {
 getSystemInfo

} from '../services/systemService'


export function registerSystemIPC(){

 ipcMain.handle(

   IPC_CHANNELS.GET_SYSTEM_INFO,

   ()=>{

     return getSystemInfo()

   }

 )

}
