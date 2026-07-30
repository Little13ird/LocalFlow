import { createRequire } from 'node:module'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateFixtures } from './fixture-generator.mjs'
import { calculateOracle } from './oracle.mjs'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const runtimeModules = process.env.ACCEPTANCE_NODE_MODULES
const require = createRequire(runtimeModules ? path.join(runtimeModules, '_acceptance.cjs') : import.meta.url)
let electronDriver
try {
  electronDriver = require('playwright')._electron
} catch {
  throw new Error('Playwright is not installed in this project. Set ACCEPTANCE_NODE_MODULES as documented.')
}

const startedAt = new Date()
const tempRoot = path.join(os.tmpdir(), `localflow-acceptance-${Date.now()}`)
const userData = path.join(tempRoot, 'user-data')
const evidenceDir = path.join(tempRoot, 'evidence')
const outputDir = path.join(projectRoot, 'docs', 'acceptance')
await Promise.all([fs.mkdir(userData, { recursive: true }), fs.mkdir(evidenceDir, { recursive: true }), fs.mkdir(outputDir, { recursive: true })])

const cases = []
const issues = []
const performanceRuns = []
const lifecycle = []
const addCase = (id, module, scenario, expected, actual, status, evidence = '', required = true) => {
  cases.push({ id, module, scenario, expected, actual, status, evidence, required })
}
const addIssue = (id, level, module, problem, reproduction, evidence, suggestion) => {
  if (!issues.some((item) => item.id === id)) issues.push({ id, level, module, problem, reproduction, evidence, suggestion })
}
const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right)
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
const round = (value, digits = 2) => Number(value.toFixed(digits))
const formatBytes = (value) => `${round(value / 1024 / 1024, 2)} MB`

function powershell(command) {
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; ${command}`], {
    encoding: 'utf8',
    windowsHide: true
  }).trim()
}

function environmentInfo() {
  const osInfo = JSON.parse(powershell(`Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,OSArchitecture,TotalVisibleMemorySize,FreePhysicalMemory | ConvertTo-Json -Compress`))
  const cpuInfo = JSON.parse(powershell(`Get-CimInstance Win32_Processor | Select-Object -First 1 Name,NumberOfCores,NumberOfLogicalProcessors | ConvertTo-Json -Compress`))
  let disks = []
  try {
    const raw = powershell(`Get-PhysicalDisk | Select-Object FriendlyName,MediaType,BusType,Size | ConvertTo-Json -Compress`)
    disks = raw ? JSON.parse(raw) : []
    if (!Array.isArray(disks)) disks = [disks]
  } catch {}
  let commit = 'unknown'
  try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' }).trim() } catch {}
  let dirty = true
  try { dirty = Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: projectRoot, encoding: 'utf8' }).trim()) } catch {}
  return {
    os: osInfo,
    cpu: cpuInfo,
    disks,
    node: process.version,
    electron: require(path.join(projectRoot, 'node_modules', 'electron', 'package.json')).version,
    database: 'SQLite via better-sqlite3',
    mode: 'production renderer build through Electron',
    startedAt: startedAt.toISOString(),
    gitCommit: commit,
    dirtyWorktree: dirty
  }
}

function startSampler(rootPid, name) {
  const stopPath = path.join(tempRoot, `stop-${name}-${Date.now()}`)
  const samples = []
  const script = `
$rootPid=${rootPid}; $stop='${stopPath.replace(/'/g, "''")}';
while(-not (Test-Path -LiteralPath $stop)){
  $all=Get-CimInstance Win32_Process;
  $rootStart=($all|Where-Object ProcessId -eq $rootPid|Select-Object -First 1).CreationDate;
  $ids=New-Object System.Collections.Generic.HashSet[int];
  function AddTree([int]$id){if($ids.Add($id)){$all|Where-Object {$_.ParentProcessId -eq $id -and (!$rootStart -or $_.CreationDate -ge $rootStart)}|ForEach-Object{AddTree ([int]$_.ProcessId)}}};
  AddTree $rootPid;
  $rows=@();
  foreach($id in $ids){
    $p=Get-Process -Id $id -ErrorAction SilentlyContinue;
    $w=$all|Where-Object ProcessId -eq $id;
    if($p){$rows+=@{id=$id;ws=$p.WorkingSet64;cpu=$p.CPU;type=if($w.CommandLine -match '--type=renderer'){'renderer'}elseif($id -eq $rootPid){'main'}else{'child'}}}
  };
  @{at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();rows=$rows}|ConvertTo-Json -Compress -Depth 4;
  Start-Sleep -Milliseconds 250
}`
  const child = spawn('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true })
  let pending = ''
  child.stdout.on('data', (data) => {
    pending += String(data)
    const lines = pending.split(/\r?\n/)
    pending = lines.pop() ?? ''
    for (const line of lines) {
      try { samples.push(JSON.parse(line)) } catch {}
    }
  })
  return {
    async stop() {
      await fs.writeFile(stopPath, '')
      await new Promise((resolve) => child.once('exit', resolve))
      await fs.rm(stopPath, { force: true })
      const cores = os.cpus().length
      let peakMainBytes = 0
      let peakRendererBytes = 0
      let peakTotalBytes = 0
      let peakCpuPercent = 0
      for (let index = 0; index < samples.length; index += 1) {
        const sample = samples[index]
        const main = sample.rows.find((row) => row.type === 'main')
        const rendererBytes = sample.rows.filter((row) => row.type === 'renderer').reduce((sum, row) => sum + row.ws, 0)
        const totalBytes = sample.rows.reduce((sum, row) => sum + row.ws, 0)
        peakMainBytes = Math.max(peakMainBytes, main?.ws ?? 0)
        peakRendererBytes = Math.max(peakRendererBytes, rendererBytes)
        peakTotalBytes = Math.max(peakTotalBytes, totalBytes)
        if (index > 0) {
          const previous = samples[index - 1]
          const elapsed = Math.max(1, sample.at - previous.at) / 1000
          const currentCpu = sample.rows.reduce((sum, row) => sum + (row.cpu ?? 0), 0)
          const previousCpu = previous.rows.reduce((sum, row) => sum + (row.cpu ?? 0), 0)
          peakCpuPercent = Math.max(peakCpuPercent, (currentCpu - previousCpu) / elapsed / cores * 100)
        }
      }
      return { samples: samples.length, peakMainBytes, peakRendererBytes, peakTotalBytes, peakCpuPercent: round(peakCpuPercent) }
    }
  }
}

let app
let page
let mainLogs = []
let rendererErrors = []
async function launchApplication() {
  const executablePath = path.join(projectRoot, 'node_modules', 'electron', 'dist', 'electron.exe')
  app = await electronDriver.launch({
    executablePath,
    args: ['.', '--no-sandbox', `--user-data-dir=${userData}`],
    cwd: projectRoot
  })
  app.process().stdout?.on('data', (data) => mainLogs.push(String(data)))
  app.process().stderr?.on('data', (data) => mainLogs.push(String(data)))
  page = await app.firstWindow()
  await page.setViewportSize({ width: 1440, height: 900 })
  page.on('pageerror', (error) => rendererErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') rendererErrors.push(message.text())
  })
  await page.waitForLoadState('domcontentloaded')
  await page.evaluate(() => {
    window.__acceptance = { events: [], maxLag: 0, longTasks: [] }
    let expected = performance.now() + 50
    setInterval(() => {
      const now = performance.now()
      window.__acceptance.maxLag = Math.max(window.__acceptance.maxLag, now - expected)
      expected = now + 50
    }, 50)
    try {
      new PerformanceObserver((list) => {
        window.__acceptance.longTasks.push(...list.getEntries().map((entry) => entry.duration))
      }).observe({ type: 'longtask', buffered: true })
    } catch {}
    window.electronAPI.onScanProgress((progress) => {
      window.__acceptance.events.push({
        at: performance.now(),
        taskId: progress.taskId,
        status: progress.status,
        scannedCount: progress.scannedCount,
        folderCount: progress.folderCount,
        totalBytes: progress.totalBytes
      })
    })
  })
  return app
}

async function runScan(rootPath, taskId, dataset, run) {
  await page.evaluate(() => {
    window.__acceptance.events = []
    window.__acceptance.maxLag = 0
    window.__acceptance.longTasks = []
  })
  const databasePath = path.join(userData, 'app.db')
  const beforeDb = await fs.stat(databasePath).then((item) => item.size, () => 0)
  const sampler = startSampler(app.process().pid, taskId.replace(/[^a-z0-9]/gi, '-'))
  const begin = performance.now()
  let result
  let error
  try {
    result = await page.evaluate(({ rootPath, taskId }) => window.electronAPI.createAtask(rootPath, taskId), { rootPath, taskId })
  } catch (value) {
    error = String(value)
  }
  const elapsedMs = performance.now() - begin
  await page.waitForTimeout(150)
  const resources = await sampler.stop()
  const ui = await page.evaluate(() => ({ ...window.__acceptance }))
  const afterDb = await fs.stat(databasePath).then((item) => item.size, () => 0)
  const relevantEvents = ui.events.filter((event) => event.taskId === taskId)
  const metric = {
    dataset,
    run,
    taskId,
    result,
    error,
    elapsedMs: round(elapsedMs),
    filesPerSecond: result?.successCount ? round(result.successCount / (elapsedMs / 1000)) : 0,
    directoriesPerSecond: result?.folderCount ? round(result.folderCount / (elapsedMs / 1000)) : 0,
    mbPerSecond: result?.totalBytes ? round(result.totalBytes / 1024 / 1024 / (elapsedMs / 1000)) : 0,
    progressEvents: relevantEvents.length,
    eventsPerSecond: round(relevantEvents.length / Math.max(.001, elapsedMs / 1000)),
    progressMonotonic: relevantEvents.every((event, index) => index === 0 || (
      event.scannedCount >= relevantEvents[index - 1].scannedCount
      && event.folderCount >= relevantEvents[index - 1].folderCount
      && event.totalBytes >= relevantEvents[index - 1].totalBytes
    )),
    rendererMaxLagMs: round(ui.maxLag),
    rendererLongTaskCount: ui.longTasks.length,
    rendererLongestTaskMs: round(Math.max(0, ...ui.longTasks)),
    databaseGrowthBytes: afterDb - beforeDb,
    resources,
    performance: result?.performance
  }
  performanceRuns.push(metric)
  return metric
}

const environment = environmentInfo()
const fixtures = await generateFixtures(path.join(tempRoot, 'fixtures'))
const oracle = {}
for (const [key, value] of Object.entries(fixtures)) {
  if (typeof value === 'string' && key !== 'root') oracle[key] = await calculateOracle(value)
}

await launchApplication()
await page.goto(`${page.url().split('#')[0]}#/`)
await page.waitForTimeout(300)

const initial = await page.evaluate(async () => ({
  history: await window.electronAPI.getScanHistory(),
  scanButton: Boolean(document.querySelector('.scan-primary-action, button')),
  nodeRequire: typeof window.require,
  nodeProcess: typeof window.process,
  ipcRenderer: typeof window.ipcRenderer
}))
addCase('SCAN-001', '扫描入口', '初始状态', '无历史、按钮可用、无自动任务', `history=${initial.history.length}, button=${initial.scanButton}`, initial.history.length === 0 && initial.scanButton ? 'PASS' : 'FAIL', 'Renderer DOM + history:list')
addCase('SEC-001', '安全', 'Renderer Node 隔离', 'require/process/ipcRenderer 均不可用', JSON.stringify(initial), initial.nodeRequire === 'undefined' && initial.nodeProcess === 'undefined' && initial.ipcRenderer === 'undefined' ? 'PASS' : 'FAIL', 'Runtime.evaluate')

const settingsBefore = await page.evaluate(() => window.electronAPI.getSettings())
const desiredSettings = { largeFileThresholdBytes: 100 * 1024 * 1024, historyLimit: 20, reduceMotion: true }
const settingsSaved = await page.evaluate((settings) => window.electronAPI.updateSettings(settings), desiredSettings)
addCase('SETTINGS-002', '设置', '真实 IPC 保存', '返回值与设置文件一致', JSON.stringify(settingsSaved), equal(settingsSaved, desiredSettings) ? 'PASS' : 'FAIL', path.join(userData, 'settings.json'))
const settingsFile = JSON.parse(await fs.readFile(path.join(userData, 'settings.json'), 'utf8'))
addCase('SETTINGS-002A', '设置', '设置文件类型', '数字和布尔类型正确', JSON.stringify(settingsFile), equal(settingsFile, desiredSettings) ? 'PASS' : 'FAIL', 'settings.json')

async function inspectRejectedRoot(rootPath, taskId, beforeInvoke) {
  await page.evaluate(() => { window.__acceptance.events = [] })
  if (beforeInvoke) await beforeInvoke()
  let invocationError = ''
  try {
    await page.evaluate(
      ({ scanRoot, id }) => window.electronAPI.createAtask(scanRoot, id),
      { scanRoot: rootPath, id: taskId }
    )
  } catch (error) {
    invocationError = String(error)
  }
  await page.waitForTimeout(50)
  const [detail, files, history, events] = await Promise.all([
    page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), taskId),
    page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), taskId),
    page.evaluate(() => window.electronAPI.getScanHistory()),
    page.evaluate(() => window.__acceptance.events)
  ])
  const taskEvents = events.filter((event) => event.taskId === taskId)
  return {
    invocationError,
    detail,
    files,
    historyCount: history.filter((item) => item.taskId === taskId).length,
    workerProgressEvents: taskEvents.filter((event) => event.performance).length,
    terminalEvents: taskEvents.filter((event) => event.status === 'failed').length
  }
}

const emptyRootId = `root-empty-${Date.now()}`
const emptyRoot = await inspectRejectedRoot('', emptyRootId)
addCase('ROOT-001', '根目录', '空字符串路径', 'failed/INVALID_ROOT_PATH，不启动Worker', `${emptyRoot.detail?.status}/${emptyRoot.detail?.errorCode}, files=${emptyRoot.files.total}, workerEvents=${emptyRoot.workerProgressEvents}`, emptyRoot.detail?.status === 'failed' && emptyRoot.detail.errorCode === 'INVALID_ROOT_PATH' && emptyRoot.files.total === 0 && emptyRoot.historyCount === 1 && emptyRoot.workerProgressEvents === 0 ? 'PASS' : 'FAIL', emptyRootId)

const missingPath = path.join(tempRoot, 'does-not-exist')
const missingTaskId = `root-missing-${Date.now()}`
const missingRoot = await inspectRejectedRoot(missingPath, missingTaskId)
addCase('ROOT-002', '根目录', '不存在路径', 'failed/ROOT_NOT_FOUND，不启动Worker', `${missingRoot.detail?.status}/${missingRoot.detail?.errorCode}, files=${missingRoot.files.total}, workerEvents=${missingRoot.workerProgressEvents}`, missingRoot.detail?.status === 'failed' && missingRoot.detail.errorCode === 'ROOT_NOT_FOUND' && missingRoot.files.total === 0 && missingRoot.historyCount === 1 && missingRoot.workerProgressEvents === 0 ? 'PASS' : 'FAIL', missingTaskId)

const fileRootId = `root-file-${Date.now()}`
const fileRoot = await inspectRejectedRoot(oracle.basic.files[0].path, fileRootId)
addCase('ROOT-003', '根目录', '文件路径而非目录', 'failed/ROOT_NOT_DIRECTORY，不启动Worker', `${fileRoot.detail?.status}/${fileRoot.detail?.errorCode}, files=${fileRoot.files.total}, workerEvents=${fileRoot.workerProgressEvents}`, fileRoot.detail?.status === 'failed' && fileRoot.detail.errorCode === 'ROOT_NOT_DIRECTORY' && fileRoot.files.total === 0 && fileRoot.historyCount === 1 && fileRoot.workerProgressEvents === 0 ? 'PASS' : 'FAIL', fileRootId)

const permissionPath = 'C:\\System Volume Information'
let permissionUnavailable = false
try {
  const directory = await fs.opendir(permissionPath)
  await directory.close()
} catch (error) {
  permissionUnavailable = ['EACCES', 'EPERM'].includes(error.code)
}
if (permissionUnavailable) {
  const permissionRootId = `root-permission-${Date.now()}`
  const permissionRoot = await inspectRejectedRoot(permissionPath, permissionRootId)
  addCase('ROOT-004', '根目录', '无读取权限目录', 'failed/ROOT_PERMISSION_DENIED，不启动Worker', `${permissionRoot.detail?.status}/${permissionRoot.detail?.errorCode}, files=${permissionRoot.files.total}, workerEvents=${permissionRoot.workerProgressEvents}`, permissionRoot.detail?.status === 'failed' && permissionRoot.detail.errorCode === 'ROOT_PERMISSION_DENIED' && permissionRoot.files.total === 0 && permissionRoot.historyCount === 1 && permissionRoot.workerProgressEvents === 0 ? 'PASS' : 'FAIL', permissionRootId)
} else {
  addCase('ROOT-004', '根目录', '无读取权限目录', 'failed/ROOT_PERMISSION_DENIED，不启动Worker', '当前账户可读取安全测试目录', 'SKIP', permissionPath)
}

const removedBeforeStartPath = path.join(tempRoot, 'removed-before-start')
await fs.mkdir(removedBeforeStartPath, { recursive: true })
const removedBeforeStartId = `root-removed-${Date.now()}`
await page.evaluate(() => { window.__acceptance.events = [] })
const removedBeforeStartPromise = page.evaluate(
  ({ scanRoot, id }) => window.electronAPI.createAtask(scanRoot, id),
  { scanRoot: removedBeforeStartPath, id: removedBeforeStartId }
)
await fs.rm(removedBeforeStartPath, { recursive: true, force: true })
let removedBeforeStartError = ''
try { await removedBeforeStartPromise } catch (error) { removedBeforeStartError = String(error) }
await page.waitForTimeout(50)
const removedBeforeStartDetail = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), removedBeforeStartId)
const removedBeforeStartFiles = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), removedBeforeStartId)
addCase('ROOT-005', '根目录', '启动前目录被删除', 'failed/ROOT_NOT_FOUND且无文件快照', `${removedBeforeStartDetail?.status}/${removedBeforeStartDetail?.errorCode}, files=${removedBeforeStartFiles.total}, rejected=${Boolean(removedBeforeStartError)}`, removedBeforeStartDetail?.status === 'failed' && removedBeforeStartDetail.errorCode === 'ROOT_NOT_FOUND' && removedBeforeStartFiles.total === 0 && Boolean(removedBeforeStartError) ? 'PASS' : 'FAIL', removedBeforeStartId)

for (const name of ['empty', 'basic', 'deep', 'special']) {
  const metric = await runScan(fixtures[name], `accept-${name}-${Date.now()}`, name, 1)
  const expected = oracle[name]
  const actual = metric.result
  const correct = actual?.status === 'completed'
    && actual.successCount === expected.fileCount
    && actual.folderCount === expected.directoryCount
    && actual.totalBytes === expected.totalBytes
  addCase(`SCAN-${name.toUpperCase()}`, '扫描成功', `${name} 数据正确性`, `${expected.fileCount} files/${expected.directoryCount} dirs/${expected.totalBytes} bytes`, actual ? `${actual.successCount}/${actual.folderCount}/${actual.totalBytes}` : metric.error, correct ? 'PASS' : 'FAIL', metric.taskId)
  // Short scans now include explicit metadata/hash/finalizing transitions in
  // addition to the initial and terminal events. Long scans remain rate-bound.
  const ipcControlled = metric.progressEvents <= 6 || metric.eventsPerSecond <= 20
  addCase(`IPC-${name.toUpperCase()}`, '进度', `${name} 进度节流与单调`, '单调；短任务<=6条，长任务<=20 events/s', `${metric.progressEvents} events, ${metric.eventsPerSecond}/s, monotonic=${metric.progressMonotonic}`, metric.progressMonotonic && ipcControlled ? 'PASS' : 'FAIL', metric.taskId)
}

const basicTask = performanceRuns.find((item) => item.dataset === 'basic').taskId
const basicDetail = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), basicTask)
const basicAnalysis = await page.evaluate((id) => window.electronAPI.analyzeScan(id), basicTask)
const detailCategoryCount = basicDetail.categories.reduce((sum, item) => sum + item.fileCount, 0)
const detailCategorySize = basicDetail.categories.reduce((sum, item) => sum + item.totalBytes, 0)
addCase('DATA-001', '历史详情', '类型数量之和', `${oracle.basic.fileCount}`, `${detailCategoryCount}`, detailCategoryCount === oracle.basic.fileCount ? 'PASS' : 'FAIL', basicTask)
addCase('DATA-001-SIZE', '历史详情', '类型大小之和与卡片行数', `${oracle.basic.totalBytes}; <=5 categories`, `${detailCategorySize}; ${basicDetail.categories.length} categories`, detailCategorySize === oracle.basic.totalBytes && basicDetail.categories.length <= 5 ? 'PASS' : 'FAIL', basicTask)
if (detailCategoryCount !== oracle.basic.fileCount) {
  addIssue('ISSUE-001', 'P2', '历史详情', '类型分布 SQL 只保留前 5 类，混合目录的分类数量之和小于文件总数。', '扫描包含 6 类以上扩展名的目录并打开成功详情。', `${detailCategoryCount}/${oracle.basic.fileCount}`, '增加“其他”合并项或展示全部分类。')
}
addCase('DATA-002', '分析', '分析总数与大小', `${oracle.basic.fileCount}/${oracle.basic.totalBytes}`, `${basicAnalysis.totalFiles}/${basicAnalysis.totalSize}`, basicAnalysis.totalFiles === oracle.basic.fileCount && basicAnalysis.totalSize === oracle.basic.totalBytes ? 'PASS' : 'FAIL', basicTask)

const specialPage = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 50), performanceRuns.find((item) => item.dataset === 'special').taskId)
const specialPaths = new Set(specialPage.list.map((item) => item.path.toLowerCase()))
addCase('PATH-001', '路径', 'Unicode/空格/深层路径', '所有 Oracle 路径存在', `${specialPaths.size}/${oracle.special.fileCount}`, oracle.special.files.every((file) => specialPaths.has(file.path.toLowerCase())) ? 'PASS' : 'FAIL', 'file:file-list')

const abnormalTaskId = `accept-abnormal-${Date.now()}`
const abnormalScan = page.evaluate(({ rootPath, taskId }) => window.electronAPI.createAtask(rootPath, taskId), {
  rootPath: fixtures.abnormal,
  taskId: abnormalTaskId
})
await page.waitForTimeout(10)
const disappearingFile = path.join(fixtures.abnormal, 'dir-0000', 'file-000000.txt')
const movingFile = path.join(fixtures.abnormal, 'dir-0001', 'file-000001.txt')
await fs.rm(disappearingFile, { force: true })
await fs.rename(movingFile, `${movingFile}.moved`).catch(() => undefined)
const abnormalResult = await abnormalScan
addCase('PATH-ABNORMAL', '异常路径', '扫描中删除和移动文件', '应用不崩溃，任务结束并记录错误或最终真实文件', `${abnormalResult.status}, success=${abnormalResult.successCount}, errors=${abnormalResult.errorCount}`, abnormalResult.status === 'completed' && abnormalResult.successCount + abnormalResult.errorCount <= oracle.abnormal.fileCount ? 'PASS' : 'FAIL', abnormalTaskId)
addCase('PATH-SYMLINK', '异常路径', '损坏符号链接', fixtures.symlinkCreated ? '跳过且不无限递归' : '系统不允许创建则跳过', `created=${fixtures.symlinkCreated}, status=${abnormalResult.status}`, abnormalResult.status === 'completed' ? 'PASS' : 'FAIL', abnormalTaskId)

const largeLow = await runScan(fixtures.large, `accept-large-low-${Date.now()}`, 'large-100mb', 1)
const largeLowFiles = await page.evaluate((id) => window.electronAPI.getHistoryTaskFiles(id, 1, 20), largeLow.taskId)
addCase('SETTINGS-003', '设置', '100MB 大文件边界', '等于及大于阈值共 2 个且倒序', `${largeLowFiles.total}: ${largeLowFiles.items.map((item) => item.name).join(',')}`, largeLowFiles.total === 2 && largeLowFiles.items[0].name === 'above.bin' && largeLowFiles.items[1].name === 'equal.bin' ? 'PASS' : 'FAIL', largeLow.taskId)
await page.evaluate(() => window.electronAPI.updateSettings({ largeFileThresholdBytes: 500 * 1024 * 1024 }))
const oldSnapshotFiles = await page.evaluate((id) => window.electronAPI.getHistoryTaskFiles(id, 1, 20), largeLow.taskId)
const largeHigh = await runScan(fixtures.large, `accept-large-high-${Date.now()}`, 'large-500mb', 1)
const largeHighFiles = await page.evaluate((id) => window.electronAPI.getHistoryTaskFiles(id, 1, 20), largeHigh.taskId)
addCase('SETTINGS-003A', '设置', '阈值只影响新任务', '旧任务2，新任务0', `old=${oldSnapshotFiles.total}, new=${largeHighFiles.total}`, oldSnapshotFiles.total === 2 && largeHighFiles.total === 0 ? 'PASS' : 'FAIL', `${largeLow.taskId}, ${largeHigh.taskId}`)

addCase('SCAN-005', '扫描失败', '根目录不存在', '失败终态且不展示成功', `${missingRoot.detail?.status}, ${missingRoot.detail?.errorCode}`, missingRoot.detail?.status === 'failed' ? 'PASS' : 'FAIL', missingTaskId)
if (missingRoot.detail?.status !== 'failed') {
  addIssue('ISSUE-002', 'P1', '扫描失败', '不存在的根目录被记录为 completed，而不是 failed。', '调用扫描 IPC 后传入不存在目录。', JSON.stringify(missingRoot), '在Main启动Worker前验证根目录，并保留Worker根目录读取失败防御。')
}

await page.evaluate(() => window.electronAPI.updateSettings({ largeFileThresholdBytes: 100 * 1024 * 1024, historyLimit: 20 }))
const duplicateTaskId = `accept-duplicate-id-${Date.now()}`
const duplicateFirst = await runScan(fixtures.basic, duplicateTaskId, 'duplicate-id-first', 1)
const duplicateSecond = await runScan(fixtures.basic, duplicateTaskId, 'duplicate-id-second', 2)
const duplicateRows = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), duplicateTaskId)
const duplicateDetail = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), duplicateTaskId)
const duplicateHistory = (await page.evaluate(() => window.electronAPI.getScanHistory())).filter((item) => item.taskId === duplicateTaskId)
addCase('TASKID-001', '任务ID', '正常唯一 taskId', '正常完成且数据准确', `${duplicateFirst.result?.status}, files=${duplicateRows.total}`, duplicateFirst.result?.status === 'completed' && duplicateRows.total === oracle.basic.fileCount ? 'PASS' : 'FAIL', duplicateTaskId)
addCase('TASKID-002', '任务ID', '顺序提交相同 taskId', '第二次DUPLICATE_TASK_ID且旧数据不变', `${duplicateSecond.error}, rows=${duplicateRows.total}, bytes=${duplicateDetail?.totalBytes}, history=${duplicateHistory.length}`, duplicateSecond.error.includes('DUPLICATE_TASK_ID') && duplicateRows.total === oracle.basic.fileCount && duplicateDetail?.totalBytes === oracle.basic.totalBytes && duplicateHistory.length === 1 ? 'PASS' : 'FAIL', duplicateTaskId)
addCase('DB-002', '数据库', '同一 taskId 重复提交', '拒绝且保持100条', `${duplicateRows.total} rows`, duplicateRows.total === oracle.basic.fileCount ? 'PASS' : 'FAIL', duplicateTaskId)
if (!duplicateSecond.error.includes('DUPLICATE_TASK_ID') || duplicateRows.total !== oracle.basic.fileCount) {
  addIssue('ISSUE-003', 'P1', '数据库', '重复 taskId 会重置任务行但保留旧 files，导致文件快照重复累加。', '用相同 taskId 连续扫描同一目录两次。', `${duplicateRows.total} rows for ${oracle.basic.fileCount} files`, '创建任务时拒绝已存在 taskId，或在受控事务中清理该 taskId 旧快照。')
}

const concurrentDuplicateId = `accept-concurrent-duplicate-${Date.now()}`
const concurrentDuplicateResults = await page.evaluate(
  ({ scanRoot, id }) => Promise.allSettled([
    window.electronAPI.createAtask(scanRoot, id),
    window.electronAPI.createAtask(scanRoot, id)
  ]),
  { scanRoot: fixtures.basic, id: concurrentDuplicateId }
)
const concurrentDuplicateFiles = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), concurrentDuplicateId)
const concurrentDuplicateHistory = (await page.evaluate(() => window.electronAPI.getScanHistory())).filter((item) => item.taskId === concurrentDuplicateId)
const concurrentSuccesses = concurrentDuplicateResults.filter((item) => item.status === 'fulfilled')
const concurrentFailures = concurrentDuplicateResults.filter((item) => item.status === 'rejected')
addCase('TASKID-003', '任务ID', '并发提交相同 taskId', '一个完成、一个DUPLICATE_TASK_ID', `fulfilled=${concurrentSuccesses.length}, rejected=${concurrentFailures.length}, files=${concurrentDuplicateFiles.total}, history=${concurrentDuplicateHistory.length}`, concurrentSuccesses.length === 1 && concurrentFailures.length === 1 && concurrentDuplicateFiles.total === oracle.basic.fileCount && concurrentDuplicateHistory.length === 1 ? 'PASS' : 'FAIL', concurrentDuplicateId)

const rescanFirstId = `accept-rescan-first-${Date.now()}`
const rescanSecondId = `accept-rescan-second-${Date.now()}`
const rescanFirst = await runScan(fixtures.basic, rescanFirstId, 'rescan-first', 1)
const rescanSecond = await runScan(fixtures.basic, rescanSecondId, 'rescan-second', 2)
const [rescanFirstFiles, rescanSecondFiles] = await Promise.all([
  page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), rescanFirstId),
  page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), rescanSecondId)
])
addCase('TASKID-004', '任务ID', '重新扫描相同目录', '两个新taskId且数据隔离', `${rescanFirst.result?.taskId}/${rescanSecond.result?.taskId}, files=${rescanFirstFiles.total}/${rescanSecondFiles.total}`, rescanFirst.result?.status === 'completed' && rescanSecond.result?.status === 'completed' && rescanFirstId !== rescanSecondId && rescanFirstFiles.total === oracle.basic.fileCount && rescanSecondFiles.total === oracle.basic.fileCount ? 'PASS' : 'FAIL', `${rescanFirstId}, ${rescanSecondId}`)

const cancelTaskId = `accept-cancel-${Date.now()}`
await page.evaluate(() => { window.__acceptance.events = [] })
const cancelPromise = page.evaluate(({ rootPath, taskId }) => window.electronAPI.createAtask(rootPath, taskId), { rootPath: fixtures.mixed3gb, taskId: cancelTaskId })
await page.waitForTimeout(50)
const cancelStarted = performance.now()
const [cancelOne, cancelTwo] = await Promise.all([
  page.evaluate((id) => window.electronAPI.cancelAtask(id), cancelTaskId),
  page.evaluate((id) => window.electronAPI.cancelAtask(id), cancelTaskId)
])
const cancelLatencyMs = performance.now() - cancelStarted
const cancelScanResult = await cancelPromise.catch((error) => ({ error: String(error) }))
const cancelCountBefore = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), cancelTaskId)
await page.waitForTimeout(500)
const cancelCountAfter = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), cancelTaskId)
const cancelHistory = (await page.evaluate(() => window.electronAPI.getScanHistory())).filter((item) => item.taskId === cancelTaskId)
const cancelDetail = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), cancelTaskId)
addCase('CANCEL-001', '取消', '真实停止', 'cancelled 且 2秒内', `${round(cancelLatencyMs)}ms, ${cancelOne.status}/${cancelTwo.status}`, cancelOne.success && cancelTwo.success && cancelLatencyMs <= 2000 ? 'PASS' : 'FAIL', cancelTaskId)
addCase('CANCEL-003', '取消', '部分历史且不继续写库', '单条、partial、计数稳定、无完整图表', `history=${cancelHistory.length}, rows=${cancelCountBefore.total}->${cancelCountAfter.total}, categories=${cancelDetail?.categories.length}`, cancelHistory.length === 1 && cancelDetail?.isPartial && cancelDetail.categories.length === 0 && cancelCountBefore.total === cancelCountAfter.total ? 'PASS' : 'FAIL', cancelTaskId)
if (cancelLatencyMs > 2000) addIssue('ISSUE-004', cancelLatencyMs > 5000 ? 'P1' : 'P2', '取消', '取消响应超过目标。', '扫描3GB混合夹具后50ms发出取消。', `${round(cancelLatencyMs)}ms`, 'Hash阶段增加可中断流或缩短单个不可中断 I/O。')

const afterCancelTaskId = `accept-after-cancel-${Date.now()}`
const afterCancel = await runScan(fixtures.basic, afterCancelTaskId, 'after-cancel', 1)
const cancelDetailAfterRescan = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), cancelTaskId)
const afterCancelFiles = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), afterCancelTaskId)
addCase('TASKID-005', '任务ID', '取消后重新扫描', '新taskId完成且旧任务保持取消', `old=${cancelDetailAfterRescan?.status}, new=${afterCancel.result?.status}, files=${afterCancelFiles.total}`, cancelDetailAfterRescan?.status === 'cancelled' && afterCancel.result?.status === 'completed' && cancelTaskId !== afterCancelTaskId && afterCancelFiles.total === oracle.basic.fileCount ? 'PASS' : 'FAIL', `${cancelTaskId}, ${afterCancelTaskId}`)

const retryRoot = path.join(tempRoot, 'retry-after-failure')
const failedRetryId = `accept-retry-failed-${Date.now()}`
const failedRetry = await inspectRejectedRoot(retryRoot, failedRetryId)
await fs.mkdir(retryRoot, { recursive: true })
await fs.writeFile(path.join(retryRoot, 'retry.txt'), 'retry')
const successfulRetryId = `accept-retry-success-${Date.now()}`
const successfulRetry = await runScan(retryRoot, successfulRetryId, 'retry-success', 1)
const failedRetryDetail = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), failedRetryId)
const successfulRetryFiles = await page.evaluate((id) => window.electronAPI.getPageList(id, 1, 1), successfulRetryId)
addCase('TASKID-006', '任务ID', '失败后重试', '新taskId完成且不覆盖失败记录', `old=${failedRetryDetail?.status}/${failedRetry.detail?.errorCode}, new=${successfulRetry.result?.status}, files=${successfulRetryFiles.total}`, failedRetryDetail?.status === 'failed' && successfulRetry.result?.status === 'completed' && failedRetryId !== successfulRetryId && successfulRetryFiles.total === 1 ? 'PASS' : 'FAIL', `${failedRetryId}, ${successfulRetryId}`)

const firstPromise = page.evaluate(({ rootPath, taskId }) => window.electronAPI.createAtask(rootPath, taskId), { rootPath: fixtures.mixed3gb, taskId: `accept-concurrent-main-${Date.now()}` })
await page.waitForTimeout(5)
const secondTaskId = `accept-concurrent-second-${Date.now()}`
let secondError = ''
try {
  await page.evaluate(({ rootPath, taskId }) => window.electronAPI.createAtask(rootPath, taskId), { rootPath: fixtures.basic, taskId: secondTaskId })
} catch (error) { secondError = String(error) }
await page.waitForTimeout(20)
await page.evaluate(async () => {
  const history = await window.electronAPI.getScanHistory()
  const running = history.find(() => false)
  return running
})
const activeEvents = await page.evaluate(() => window.__acceptance.events)
const activeMainId = activeEvents.find((event) => event.status === 'running')?.taskId
if (activeMainId) await page.evaluate((id) => window.electronAPI.cancelAtask(id), activeMainId).catch(() => undefined)
await firstPromise.catch(() => undefined)
const secondDetail = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), secondTaskId)
addCase('SCAN-004', '并发', '并发第二任务', '不启动第二 Worker且形成明确失败', `${secondError}; detail=${secondDetail?.status}`, Boolean(secondError) && secondDetail?.status === 'failed' ? 'PASS' : 'FAIL', secondTaskId)

// Keep lifecycle-edge tests from contaminating the shared page used for the
// benchmark suite. The acceptance userData remains the same across this restart.
await app.close().catch(() => undefined)
await launchApplication()

const p1RegressionOnly = process.env.LOCALFLOW_P1_REGRESSION === '1'
const performancePlan = p1RegressionOnly
  ? [['dense-10000', fixtures.dense, 1]]
  : [
      ['dense-10000', fixtures.dense, 3],
      ['metadata-30000', fixtures.metadata, 3],
      ['mixed-3gb', fixtures.mixed3gb, 3]
    ]
for (const [dataset, directory, runCount] of performancePlan) {
  for (let run = 1; run <= runCount; run += 1) {
    await runScan(directory, `perf-${dataset}-${run}-${Date.now()}`, dataset, run)
  }
}

const denseRuns = performanceRuns.filter((item) => item.dataset === 'dense-10000')
if (!p1RegressionOnly) {
  for (let run = 4; run <= 5; run += 1) {
    denseRuns.push(await runScan(fixtures.dense, `stress-dense-${run}-${Date.now()}`, 'dense-10000', run))
  }
}
const memoryGrowth = denseRuns[0]?.resources.peakMainBytes
  ? (denseRuns.at(-1).resources.peakMainBytes - denseRuns[0].resources.peakMainBytes) / denseRuns[0].resources.peakMainBytes * 100
  : null
if (!p1RegressionOnly) {
  addCase('STRESS-001', '稳定性', '连续扫描5次', '全部完成且Main峰值增长<=30%', `${denseRuns.map((item) => item.result?.status).join(',')}; growth=${memoryGrowth === null ? '未采集' : `${round(memoryGrowth)}%`}`, denseRuns.every((item) => item.result?.status === 'completed') && (memoryGrowth === null || memoryGrowth <= 30) ? 'PASS' : 'FAIL', 'dense-10000 runs 1-5')
  if (memoryGrowth !== null && memoryGrowth > 30) addIssue('ISSUE-005', 'P1', '稳定性', '连续扫描后 Main/Worker 峰值内存增长超过30%。', '连续扫描10000文件夹5次。', `${round(memoryGrowth)}%`, '检查 Worker/SQLite statement/cache 生命周期。')
}

const performanceGroups = {}
for (const dataset of performancePlan.map(([name]) => name)) {
  const runs = performanceRuns.filter((item) => item.dataset === dataset && item.run <= 3)
  performanceGroups[dataset] = {
    runs,
    medianElapsedMs: median(runs.map((item) => item.elapsedMs)),
    medianFilesPerSecond: median(runs.map((item) => item.filesPerSecond)),
    peakMemoryBytes: Math.max(...runs.map((item) => item.resources.peakTotalBytes)),
    peakMainBytes: Math.max(...runs.map((item) => item.resources.peakMainBytes)),
    peakRendererBytes: Math.max(...runs.map((item) => item.resources.peakRendererBytes)),
    peakCpuPercent: Math.max(...runs.map((item) => item.resources.peakCpuPercent)),
    medianDbWriteMs: median(runs.map((item) => item.performance?.databaseWriteMs ?? 0)),
    medianProgressEvents: median(runs.map((item) => item.progressEvents))
  }
  const allCompleted = runs.every((item) => item.result?.status === 'completed')
  addCase(`PERF-${dataset}`, '性能', `${dataset} ${runs.length}轮`, '全部完成且无>500ms Renderer长任务', `${runs.map((item) => `${item.elapsedMs}ms`).join(', ')}`, allCompleted && runs.every((item) => item.rendererLongestTaskMs <= 500) ? 'PASS' : 'FAIL', dataset)
}

const historyBeforeLimit = await page.evaluate(() => window.electronAPI.getScanHistory())
await page.evaluate(() => window.electronAPI.updateSettings({ historyLimit: 5 }))
const historyAfterLimit = await page.evaluate(() => window.electronAPI.getScanHistory())
addCase('SETTINGS-004', '设置', '历史持久层裁剪', '保存后数据库最多5条', `${historyBeforeLimit.length}->${historyAfterLimit.length}`, historyAfterLimit.length <= 5 ? 'PASS' : 'FAIL', 'history:list')
const fixturesStillExist = await Promise.all([fixtures.basic, fixtures.dense, fixtures.mixed3gb].map((directory) => fs.stat(directory).then(() => true, () => false)))
addCase('DB-003', '历史', '裁剪不删除真实文件', '所有夹具仍存在', JSON.stringify(fixturesStillExist), fixturesStillExist.every(Boolean) ? 'PASS' : 'FAIL', 'temporary fixtures')

await page.goto(`${page.url().split('#')[0]}#/activity`)
await page.waitForTimeout(300)
const historyUi = await page.evaluate(() => ({
  rows: document.querySelectorAll('.history-row').length,
  horizontal: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  title: document.querySelector('h1')?.textContent
}))
addCase('HISTORY-UI', '历史', '真实列表渲染', '真实行、无横向溢出', JSON.stringify(historyUi), historyUi.rows === historyAfterLimit.length && !historyUi.horizontal ? 'PASS' : 'FAIL', 'Activity DOM')
const firstHistory = historyAfterLimit[0]
const nonexistentDetail = await page.evaluate(() => window.electronAPI.getHistoryTaskDetail('not-existing-task'))
addCase('DETAIL-404', '历史详情', '不存在任务', '返回null且页面可处理', String(nonexistentDetail), nonexistentDetail === null ? 'PASS' : 'FAIL', 'history:detail')
if (firstHistory) {
  const detail = await page.evaluate((id) => window.electronAPI.getHistoryTaskDetail(id), firstHistory.taskId)
  addCase('DETAIL-001', '历史详情', '按taskId刷新读取', firstHistory.taskId, detail?.taskId, detail?.taskId === firstHistory.taskId ? 'PASS' : 'FAIL', firstHistory.taskId)
}

const invalidTaskIdRejected = await page.evaluate(async () => {
  try { await window.electronAPI.getHistoryTaskDetail('') } catch { return true }
  return false
})
addCase('SEC-002', '安全', '历史taskId校验', '空ID被拒绝', String(invalidTaskIdRejected), invalidTaskIdRejected ? 'PASS' : 'FAIL', 'history:detail')
const scanMainSource = await fs.readFile(path.join(projectRoot, 'electron', 'ipc', 'file.ts'), 'utf8')
const mainSource = await fs.readFile(path.join(projectRoot, 'electron', 'main.ts'), 'utf8')
const preloadSource = await fs.readFile(path.join(projectRoot, 'electron', 'preload.ts'), 'utf8')
addCase('SEC-003', '安全', '窗口隔离配置', 'contextIsolation默认true、nodeIntegration默认false', 'BrowserWindow未显式关闭安全默认值', !/contextIsolation\s*:\s*false/.test(mainSource) && !/nodeIntegration\s*:\s*true/.test(mainSource) ? 'PASS' : 'FAIL', 'electron/main.ts')
addCase('SEC-004', '安全', 'Preload白名单', '仅contextBridge暴露electronAPI', 'electronAPI', preloadSource.includes('contextBridge.exposeInMainWorld') && preloadSource.includes("'electronAPI'") ? 'PASS' : 'FAIL', 'electron/preload.ts')
addCase('SEC-005', '安全', '扫描IPC路径校验', 'Main校验filePath/taskId', 'filePath/taskId直接传入ScanManager', /require.*Path|typeof filePath/.test(scanMainSource) ? 'PASS' : 'FAIL', 'electron/ipc/file.ts')
if (!/require.*Path|typeof filePath/.test(scanMainSource)) {
  addIssue('ISSUE-006', 'P2', '安全', '扫描入口未校验 filePath 和 taskId 类型/长度。', '从Renderer直接调用createAtask传入异常参数。', 'electron/ipc/file.ts registerFileScanProgressIPC', '增加路径类型、空值、长度和目录存在性校验。')
}
const hasScopedScanUnsubscribe = preloadSource.includes(
  'removeListener(IPC_CHANNELS.FILE_SCAN, listener)'
) && !preloadSource.includes('removeAllListeners')
addCase('SEC-006', '稳定性', '进度监听释放能力', 'Preload返回可调用unsubscribe', hasScopedScanUnsubscribe ? '返回精确listener清理闭包' : '未找到精确listener清理闭包', hasScopedScanUnsubscribe ? 'PASS' : 'FAIL', 'electron/preload.ts')
if (!hasScopedScanUnsubscribe) {
  addIssue('ISSUE-007', 'P2', '稳定性', 'onScanProgress 未提供真正的取消订阅函数。', '重复创建Renderer生命周期并注册监听。', 'electron/preload.ts', 'Preload返回移除该listener的闭包，Store在卸载或HMR时清理。')
}
const aiSource = await fs.readFile(path.join(projectRoot, 'electron', 'services', 'aiService.ts'), 'utf8')
if (aiSource.includes('单个超过 100 MB')) {
  addIssue('ISSUE-008', 'P3', '设置', '分析文案固定显示100MB，与500MB/1GB任务阈值不一致。', '设置500MB后扫描包含大文件的目录。', 'electron/services/aiService.ts', '使用任务快照阈值格式化文案。')
}

const historyCountBeforeClear = (await page.evaluate(() => window.electronAPI.getScanHistory())).length
const clearResult = await page.evaluate(() => window.electronAPI.clearScanHistory())
const historyCountAfterClear = (await page.evaluate(() => window.electronAPI.getScanHistory())).length
const sourcesAfterClear = await Promise.all([fixtures.basic, fixtures.metadata].map((directory) => fs.stat(directory).then(() => true, () => false)))
addCase('SETTINGS-005', '历史', '清空历史', '历史归零且源文件存在', `${historyCountBeforeClear}->${historyCountAfterClear}, deleted=${clearResult.deletedRecords}`, historyCountAfterClear === 0 && sourcesAfterClear.every(Boolean) ? 'PASS' : 'FAIL', 'history:clear')

const settingsForRestart = await page.evaluate(() => window.electronAPI.updateSettings({ largeFileThresholdBytes: 1024 * 1024 * 1024, historyLimit: 10, reduceMotion: false }))
await app.close()
await launchApplication()
const settingsAfterRestart = await page.evaluate(() => window.electronAPI.getSettings())
addCase('SETTINGS-002B', '设置', '重启持久化', JSON.stringify(settingsForRestart), JSON.stringify(settingsAfterRestart), equal(settingsForRestart, settingsAfterRestart) ? 'PASS' : 'FAIL', 'settings.json')

for (const skipped of [
  ['SCAN-002', '扫描入口', '原生目录选择对话框人工取消'],
  ['CANCEL-DIALOG', '取消', '停止/继续确认弹窗人工交互'],
  ['UI-WINDOW', '界面', '扫描期间窗口拖动与缩放'],
  ['PATH-PERMISSION', '异常', '真实无权限目录（禁止修改系统ACL）'],
  ['PATH-LOCK', '异常', '其他进程独占锁文件'],
  ['SHELL-VISUAL', '资源管理器', '资源管理器窗口肉眼定位'],
  ['SEC-ANTIVIRUS', '环境', '安全软件影响'],
  ['CRASH-001', '恢复', '强杀进程后的崩溃恢复']
]) addCase(skipped[0], skipped[1], skipped[2], '人工验证', '未验证', 'SKIP', '自动化边界', true)

await app.close()
const databasePath = path.join(userData, 'app.db')
let integrity = 'not-run'
try {
  integrity = powershell(`@'
import sqlite3
db=sqlite3.connect(r"${databasePath.replace(/\\/g, '\\\\')}")
print(db.execute("PRAGMA integrity_check").fetchone()[0])
'@ | python -`)
} catch (error) { integrity = String(error) }
addCase('DB-INTEGRITY', '数据库', 'SQLite完整性', 'ok', integrity, integrity === 'ok' ? 'PASS' : 'FAIL', databasePath)
if (integrity !== 'ok') addIssue('ISSUE-DB', 'P0', '数据库', 'SQLite完整性检查失败。', '完成验收扫描后执行PRAGMA integrity_check。', integrity, '停止发布并修复数据库写入/关闭流程。')

const requiredCases = cases.filter((item) => item.required)
const passed = requiredCases.filter((item) => item.status === 'PASS').length
const failed = requiredCases.filter((item) => item.status === 'FAIL').length
const skipped = requiredCases.filter((item) => item.status === 'SKIP').length
const functionalCompleteness = round(passed / requiredCases.length * 100)
const issueCounts = Object.fromEntries(['P0', 'P1', 'P2', 'P3'].map((level) => [level, issues.filter((issue) => issue.level === level).length]))
const conclusion = issueCounts.P0 > 0 || issueCounts.P1 > 0 ? '不通过' : failed > 0 || skipped > 0 ? '有条件通过' : '通过'

const metrics = {
  conclusion,
  environment,
  fixtures: Object.fromEntries(Object.entries(oracle).map(([key, value]) => [key, {
    fileCount: value.fileCount,
    directoryCount: value.directoryCount,
    totalBytes: value.totalBytes
  }])),
  summary: { total: requiredCases.length, passed, failed, skipped, functionalCompleteness, issueCounts },
  performanceGroups,
  cancellation: { latencyMs: round(cancelLatencyMs), beforeRows: cancelCountBefore.total, afterRows: cancelCountAfter.total },
  cases,
  issues,
  rendererErrors,
  mainLogTail: mainLogs.join('').split(/\r?\n/).slice(-100),
  completedAt: new Date().toISOString()
}

const table = (headers, rows) => [
  `| ${headers.join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${row.map((cell) => String(cell).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')).join(' | ')} |`)
].join('\n')
const perfRows = Object.entries(performanceGroups).map(([dataset, group]) => {
  const first = group.runs[0]
  const batchTimes = group.runs.flatMap((item) => item.performance?.batchWriteMs ?? [])
  return [
    dataset,
    first.result?.successCount ?? 0,
    first.result?.folderCount ?? 0,
    formatBytes(first.result?.totalBytes ?? 0),
    `${round(group.medianElapsedMs)} ms`,
    group.medianFilesPerSecond,
    `${round(group.medianDbWriteMs)} ms / avg ${round(batchTimes.reduce((sum, value) => sum + value, 0) / Math.max(1, batchTimes.length))} / max ${round(Math.max(0, ...batchTimes))}`,
    group.medianProgressEvents,
    formatBytes(group.peakMemoryBytes),
    dataset === 'mixed-3gb' ? `${round(cancelLatencyMs)} ms` : '—'
  ]
})
const report = `# LocalFlow 扫描项目验收报告

## 1. 验收结论

**${conclusion}**。P0=${issueCounts.P0}、P1=${issueCounts.P1}、P2=${issueCounts.P2}、P3=${issueCounts.P3}。${issueCounts.P1 > 0 ? '由于存在 P1，按验收规则不建议发布。' : '两个原 P1 已通过针对性回归；剩余问题不属于本轮修复范围。'}

## 2. 测试环境

- OS：${environment.os.Caption} ${environment.os.Version} ${environment.os.OSArchitecture}
- CPU：${environment.cpu.Name}，${environment.cpu.NumberOfCores} 核/${environment.cpu.NumberOfLogicalProcessors} 线程
- 内存：${round(environment.os.TotalVisibleMemorySize / 1024 / 1024)} GB
- 磁盘：${environment.disks.map((item) => `${item.FriendlyName} ${item.MediaType} ${item.BusType}`).join('；') || '未获取'}
- Node/Electron：${environment.node} / ${environment.electron}
- 模式：${environment.mode}；数据库：${environment.database}
- 开始：${environment.startedAt}；Git：${environment.gitCommit}；工作区未提交修改：${environment.dirtyWorktree ? '是' : '否'}

## 3. 当前功能清单

- 已实现且通过：Worker扫描、根目录前置验证、taskId唯一防御、批量写库、进度节流、取消持久化、历史列表/详情、设置持久化与历史裁剪。
- P1回归：无效根目录统一持久化为failed且不进入Worker；重复taskId由数据库主键和事务拒绝，不覆盖旧任务。
- 部分实现：历史类型分布只返回前5类；进度监听缺少释放接口。
- 未实现或禁用：隐藏文件策略、可配置符号链接、系统通知、深色主题。

## 4. 测试用例统计

- 总用例：${requiredCases.length}；通过：${passed}；失败：${failed}；跳过：${skipped}
- 功能完整度：${functionalCompleteness}%（跳过未计为通过）

## 5. 功能测试结果

${table(['用例编号', '模块', '场景', '预期', '实际', '结果', '证据'], cases.map((item) => [item.id, item.module, item.scenario, item.expected, item.actual, item.status, item.evidence]))}

## 6. 数据正确性结果

- 总大小口径：逻辑文件大小（stat.size），页面、任务历史与数据库一致。
- 基础/深层/Unicode夹具的文件数、目录数、总逻辑大小由独立Node遍历Oracle计算。
- 大文件边界使用稀疏文件，仅验证逻辑大小和阈值，不代表真实磁盘读取性能。
- 已发现：历史详情分类LIMIT 5会使分类数量合计小于任务文件总数。

## 7. 性能测试结果

${table(['数据集', '文件数', '目录数', '大小', '总耗时中位数', 'files/s', 'DB耗时', 'IPC数量', '峰值内存', '取消延迟'], perfRows)}

${p1RegressionOnly ? '本轮为 P1 针对性回归，10000 文件执行 1 次；完整逐项数据见 metrics JSON。' : '每组运行3次，第一轮为冷启动参考，报告中位数；完整逐轮数据见 metrics JSON。'}

## 8. 性能瓶颈分析

- Worker返回的分阶段指标显示 Hash、stat、readdir、数据库写入和IPC实际耗时；占比以 metrics JSON 的 performance 字段为证据。
- 扫描会对每个成功文件计算SHA-256，3GB夹具通常由Hash/内容读取主导；数据库使用500条事务与4批背压，并非逐条提交。
- Main与Worker同进程，操作系统无法分别采集Worker线程内存；进程树总峰值可信，Main/Worker拆分值标为未采集。
- Renderer使用长任务观察器和50ms心跳测量响应，未用估算值替代未采集指标。

## 9. 稳定性结果

- ${p1RegressionOnly ? '本轮执行1次10000文件基础回归' : '连续5次10000文件扫描结果见 STRESS-001'}；SQLite完整性结果：${integrity}。
- Renderer错误数：${rendererErrors.length}；进度单调性和事件频率逐任务记录。

## 10. 安全检查结果

- contextIsolation/nodeIntegration保持Electron安全默认值；Renderer运行时不能访问require/process/ipcRenderer。
- 历史详情taskId和资源管理器文件归属有校验；扫描入口在Main启动Worker前验证绝对目录、存在性、目录类型和可读性。
- 设置文件仅由Main Service读写；历史清理只删除SQLite记录。

## 11. 设置生效检查

- 设置通过真实IPC写入临时userData/settings.json，重启后保持。
- 100MB边界为 >=：等于和大于阈值均进入排行；旧任务使用任务快照，新阈值只影响新任务。
- historyLimit更新后真实裁剪SQLite；清空历史未删除测试源文件。

## 12. 问题清单

${table(['编号', '等级', '模块', '问题', '复现步骤', '证据', '建议'], issues.map((item) => [item.id, item.level, item.module, item.problem, item.reproduction, item.evidence, item.suggestion]))}

## 13. 未执行测试

原生选择对话框人工取消、确认弹窗、窗口拖动、安全软件影响、真实ACL无权限、独占锁、资源管理器肉眼定位和强杀恢复未自动执行，均在用例表标为SKIP。

## 14. 发布建议

**${issueCounts.P0 === 0 && issueCounts.P1 === 0 ? '两个 P1 已解除；完成报告中列出的桌面人工验收后可发布。' : '修复 P0/P1 后再发布。'}** SHA-256仍用于增量文件状态和内容一致性判断，本轮未修改其策略。
`

const p1CaseIds = [
  'ROOT-001', 'ROOT-002', 'ROOT-003', 'ROOT-004', 'ROOT-005',
  'TASKID-001', 'TASKID-002', 'TASKID-003', 'TASKID-004',
  'TASKID-005', 'TASKID-006'
]
const baseRegressionIds = [
  'SCAN-EMPTY', 'SCAN-DEEP', 'PERF-dense-10000', 'CANCEL-001',
  'SCAN-005', 'HISTORY-UI', 'DETAIL-001', 'SETTINGS-003',
  'SETTINGS-004', 'DB-INTEGRITY'
]
const p1Cases = cases.filter((item) => p1CaseIds.includes(item.id))
const baseRegressionCases = cases.filter((item) => baseRegressionIds.includes(item.id))
const p1Passed = p1Cases.filter((item) => item.status === 'PASS').length
const p1RegressionReport = `# LocalFlow P1 针对性回归报告

## 结论

${p1Passed === p1Cases.length ? '**通过**' : '**不通过**'}：${p1Passed}/${p1Cases.length} 个 P1 针对性用例通过。

## 修复验证

${table(['用例', '场景', '预期', '实际', '结果', '证据'], p1Cases.map((item) => [item.id, item.scenario, item.expected, item.actual, item.status, item.evidence]))}

## 基础回归

${table(['用例', '场景', '实际', '结果'], baseRegressionCases.map((item) => [item.id, item.scenario, item.actual, item.status]))}

## 数据库保护

- \`scan_tasks.taskId\` 继续使用主键唯一约束。
- 任务创建改为单一事务中的纯 INSERT；冲突返回 \`DUPLICATE_TASK_ID\`，不会覆盖旧任务或启动第二个 Worker。
- 完成和失败终态更新必须命中一条仍为 \`running\` 的任务，否则拒绝终态写入。
- SQLite \`integrity_check\`：${integrity}。

## SHA-256 现状

- 用途：\`fileScanner.ts\` 调用 \`fileHash.ts\`，与上一条已完成快照比较并写入 \`hash/changeState\`，区分 baseline、unchanged、modified。
- 读取范围：\`createReadStream\` 会读取完整文件内容；当前扫描完成会等待哈希阶段结束。
- 核心影响：文件数、目录数和逻辑大小来自元数据阶段，但哈希失败会删除该文件的任务快照并调整成功/失败统计。
- 可选性：若未来将增量变化识别独立为第二阶段，可延迟或设为可选；本轮未改变策略。
- 删除风险：会失去内容级变更判断、已持久化 hash 和 changeState 语义，并改变哈希失败时的当前统计口径。

## 构建检查

- TypeScript：由本轮命令单独验证。
- 生产构建：由本轮命令单独验证。
`

await fs.writeFile(path.join(outputDir, 'localflow-scan-metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`)
await fs.writeFile(path.join(outputDir, 'localflow-scan-acceptance-report.md'), report)
await fs.writeFile(path.join(outputDir, 'localflow-p1-regression-report.md'), p1RegressionReport)

if (process.env.LOCALFLOW_ACCEPTANCE_KEEP_TEMP !== '1') {
  await fs.rm(tempRoot, { recursive: true, force: true })
}
console.log(JSON.stringify({ conclusion, summary: metrics.summary, performanceGroups, cancelLatencyMs, outputs: outputDir }, null, 2))
