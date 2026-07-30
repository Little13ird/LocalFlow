
export const IPC_CHANNELS = {

  GET_SYSTEM_INFO: 'get-system-info',
  GET_FLIE_INFO: 'file:get-file-info',
  SELECT_FOLDER: 'file:select-folder',
  FILE_SCAN_PROGRESS: 'file:scan-progress',
  FILE_SCAN: 'file:file-scan',
  CANCEL_SCAN: 'file:cancel-scan',
  FILE_List: 'file:file-list',
  ANALYZE_SCAN: 'file:analyze-scan',
  SCAN_HISTORY: 'history:list',
  HISTORY_DETAIL: 'history:detail',
  HISTORY_FILES: 'history:files',
  HISTORY_SHOW_FILE: 'history:show-file',
  HISTORY_OPEN_ROOT: 'history:open-root',
  CLEAR_SCAN_HISTORY: 'history:clear',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_RESET: 'settings:reset'
} as const
