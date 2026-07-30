import { ipcMain, shell } from "electron";
import { IPC_CHANNELS } from "../../shared/ipc";
import {  getFileInfo, selectFolder } from "../services/fileService";
import { createAtask, cancelScan, getList } from "../services/ScanManager";
import { analyzeScan } from "../services/aiService";
import { getScanHistory } from "../services/database/scanTaskRepository";
import {
    getHistoryTaskDetail,
    getHistoryTaskFiles,
    getHistoryTaskRoot,
    isHistoryTaskFile
} from "../services/historyDetailService";

const requireTaskId = (value: unknown) => {
    if (typeof value !== 'string' || value.length === 0 || value.length > 200) {
        throw new Error('无效的历史任务 ID');
    }
    return value;
};

export function registerFileIPC(){
ipcMain.handle(
    IPC_CHANNELS.GET_FLIE_INFO,
    (_event, filePath: string) => {
        return getFileInfo(filePath);
    }
)
}
export function registerSelectFolderIPC(){
ipcMain.handle(
    IPC_CHANNELS.SELECT_FOLDER,
    ()=>{
        return selectFolder()
    }
)
}
export function registerFileScanProgressIPC() {
    ipcMain.handle(
        IPC_CHANNELS.FILE_SCAN,
        (_event, filePath: string, taskId: string) => {
            return createAtask(filePath, taskId);
        }
    )
}

export function registerCancelScan() {
    ipcMain.handle(
        IPC_CHANNELS.CANCEL_SCAN,
        (_event, taskId: string) => {
            return cancelScan(taskId);
        }
    );
}

export function getPageList() {
    ipcMain.handle(
        IPC_CHANNELS.FILE_List,
        (_event, taskId: string, page: number, size: number) => {
            return getList(taskId, page, size);
        }
    )
}

export function registerScanAnalysisIPC() {
    ipcMain.handle(
        IPC_CHANNELS.ANALYZE_SCAN,
        (_event, taskId: string) => {
            return analyzeScan(taskId);
        }
    )
}

export function registerScanHistoryIPC() {
    ipcMain.handle(
        IPC_CHANNELS.SCAN_HISTORY,
        () => getScanHistory()
    );
    ipcMain.handle(
        IPC_CHANNELS.HISTORY_DETAIL,
        (_event, taskId: unknown) => getHistoryTaskDetail(requireTaskId(taskId))
    );
    ipcMain.handle(
        IPC_CHANNELS.HISTORY_FILES,
        (_event, taskId: unknown, page: unknown, pageSize: unknown) => {
            const safePage = Number.isInteger(page) ? Math.max(1, Number(page)) : 1;
            const safePageSize = Number.isInteger(pageSize)
                ? Math.min(50, Math.max(1, Number(pageSize)))
                : 5;
            return getHistoryTaskFiles(requireTaskId(taskId), safePage, safePageSize);
        }
    );
    ipcMain.handle(
        IPC_CHANNELS.HISTORY_SHOW_FILE,
        (_event, taskId: unknown, filePath: unknown) => {
            const safeTaskId = requireTaskId(taskId);
            if (typeof filePath !== 'string' || !isHistoryTaskFile(safeTaskId, filePath)) {
                throw new Error('文件不属于该历史任务');
            }
            shell.showItemInFolder(filePath);
            return { success: true };
        }
    );
    ipcMain.handle(
        IPC_CHANNELS.HISTORY_OPEN_ROOT,
        async (_event, taskId: unknown) => {
            const rootPath = getHistoryTaskRoot(requireTaskId(taskId));
            if (!rootPath) throw new Error('历史任务不存在');
            const errorMessage = await shell.openPath(rootPath);
            if (errorMessage) throw new Error('扫描目录当前无法打开');
            return { success: true };
        }
    );
}


// expo
