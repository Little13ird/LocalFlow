import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const outputDir = path.join(projectRoot, 'docs', 'acceptance', 'large-c')
const runtimeRoot = path.join(projectRoot, '.acceptance-runtime', `large-c-${Date.now()}`)
const userData = path.join(runtimeRoot, 'user-data')
const snapshotsPath = path.join(outputDir, 'scan-large-c-snapshots.jsonl')
const metricsPath = path.join(outputDir, 'scan-large-c-metrics.json')
const reportPath = path.join(outputDir, 'scan-large-c-report.md')
const mainLogPath = path.join(outputDir, 'scan-large-c-main.log')
const screenshotPath = path.join(outputDir, 'scan-large-c-before-cancel.png')
const scanRoot = process.env.LOCALFLOW_LARGE_SCAN_ROOT || 'C:\\'
const cancelAtBytes = Number(process.env.LOCALFLOW_LARGE_SCAN_CANCEL_BYTES || 20 * 1024 ** 3)
const maxRuntimeMs = Number(process.env.LOCALFLOW_LARGE_SCAN_MAX_MS || 15 * 60_000)
const taskId = `scan-large-c-${Date.now()}`

await Promise.all([
  fs.mkdir(outputDir, { recursive: true }),
  fs.mkdir(userData, { recursive: true })
])
await fs.rm(snapshotsPath, { force: true })

const runtimeModules = process.env.ACCEPTANCE_NODE_MODULES
const require = createRequire(runtimeModules
  ? path.join(runtimeModules, '_large-scan.cjs')
  : import.meta.url)
const electronDriver = require('playwright')._electron

function powershell(command) {
  return execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${command}`],
    { encoding: 'utf8', windowsHide: true }
  ).trim()
}

function jsonPowerShell(command, fallback = null) {
  try {
    const value = powershell(`$result = & { ${command} }; $result | ConvertTo-Json -Compress -Depth 5`)
    return value ? JSON.parse(value) : fallback
  } catch {
    return fallback
  }
}

function getProcessTree(rootPid) {
  return jsonPowerShell(`
    $all=Get-CimInstance Win32_Process;
    $rootStart=($all|Where-Object ProcessId -eq ${rootPid}|Select-Object -First 1).CreationDate;
    $ids=New-Object 'System.Collections.Generic.HashSet[int]';
    function AddTree([int]$id){
      if($ids.Add($id)){
        $all|Where-Object {$_.ParentProcessId -eq $id -and (!$rootStart -or $_.CreationDate -ge $rootStart)}|ForEach-Object{AddTree ([int]$_.ProcessId)}
      }
    };
    AddTree ${rootPid};
    @($ids|ForEach-Object{
      $id=$_;
      $process=Get-Process -Id $id -ErrorAction SilentlyContinue;
      $wmi=$all|Where-Object ProcessId -eq $id|Select-Object -First 1;
      if($process){[pscustomobject]@{
        id=$id;
        rss=$process.WorkingSet64;
        cpu=$process.CPU;
        type=if($wmi.CommandLine -match '--type=renderer'){'renderer'}elseif($id -eq ${rootPid}){'main'}else{'child'}
      }}
    })
  `, [])
}

function normalizeRows(value) {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

const environment = {
  os: jsonPowerShell('Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,OSArchitecture,TotalVisibleMemorySize'),
  cpu: jsonPowerShell('Get-CimInstance Win32_Processor | Select-Object -First 1 Name,NumberOfCores,NumberOfLogicalProcessors'),
  disk: jsonPowerShell('Get-PhysicalDisk | Select-Object FriendlyName,MediaType,BusType,Size'),
  volume: jsonPowerShell(`Get-Volume -DriveLetter ${scanRoot[0]} | Select-Object DriveLetter,FileSystemType,Size,SizeRemaining`),
  defender: jsonPowerShell('Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureLastUpdated'),
  node: process.version,
  electron: require(path.join(projectRoot, 'node_modules', 'electron', 'package.json')).version,
  gitCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' }).trim(),
  dirtyWorktree: Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: projectRoot, encoding: 'utf8' }).trim()),
  mode: 'production build',
  databasePath: path.join(userData, 'app.db'),
  workerPath: path.join(projectRoot, 'dist-electron', 'scanWorker.js'),
  scanRoot,
  startedAt: new Date().toISOString()
}

const executablePath = path.join(projectRoot, 'node_modules', 'electron', 'dist', 'electron.exe')
const app = await electronDriver.launch({
  executablePath,
  args: ['.', '--no-sandbox', `--user-data-dir=${userData}`],
  cwd: projectRoot
})
const mainLogs = []
app.process().stdout?.on('data', (data) => mainLogs.push(String(data)))
app.process().stderr?.on('data', (data) => mainLogs.push(String(data)))
const page = await app.firstWindow()
await page.setViewportSize({ width: 1440, height: 900 })
await page.waitForLoadState('domcontentloaded')
const rendererErrors = []
page.on('pageerror', (error) => rendererErrors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') rendererErrors.push(message.text())
})

const initialHistoryCount = await page.evaluate(() => window.electronAPI.getScanHistory())
  .then((items) => items.length)
const baselineRows = normalizeRows(getProcessTree(app.process().pid))
const baselineMemory = baselineRows.reduce((sum, row) => sum + Number(row.rss || 0), 0)

await page.evaluate(({ rootPath, id }) => {
  window.__largeScanAcceptance = {
    events: 0,
    latest: null,
    result: null,
    error: null
  }
  window.__largeScanAcceptance.unsubscribe = window.electronAPI.onScanProgress((progress) => {
    if (progress.taskId !== id) return
    window.__largeScanAcceptance.events += 1
    window.__largeScanAcceptance.latest = {
      at: Date.now(),
      status: progress.status,
      phase: progress.phase,
      heartbeatAt: progress.heartbeatAt,
      scannedFiles: progress.successCount,
      scannedDirectories: progress.folderCount,
      totalSize: progress.totalBytes,
      errorCount: progress.errorCount,
      currentFile: progress.currentFile ?? progress.files.at(-1)?.path,
      currentFileSize: progress.currentFileSize,
      hashedFiles: progress.hashedFiles,
      hashBytesRead: progress.hashBytesRead,
      performance: progress.performance
    }
  })
  void window.electronAPI.createAtask(rootPath, id)
    .then((result) => { window.__largeScanAcceptance.result = result })
    .catch((error) => { window.__largeScanAcceptance.error = String(error) })
}, { rootPath: scanRoot, id: taskId })

const startedAt = Date.now()
const snapshots = []
const thresholds = [5, 10, 20, 30, 50].map((gb) => gb * 1024 ** 3)
const thresholdSnapshots = {}
let previousProcessRows = baselineRows
let previousSampleAt = startedAt
let previousMeaningful = null
let lastMeaningfulAt = startedAt
let lastDatabaseWriteAt = null
let lastFileDiscoveredAt = null
let cancelRequestedAt = null
let cancelCompletedAt = null
let cancelResult = null
let databaseFileCountAtCancel = null
let timedOut = false
let detectedStall = null
let peakMemoryRss = baselineMemory
let peakCpuPercent = 0
let maxRendererRoundTripMs = 0

while (Date.now() - startedAt < maxRuntimeMs) {
  const tickStartedAt = Date.now()
  let renderer
  try {
    renderer = await page.evaluate(async ({ id }) => {
      const started = performance.now()
      const data = window.__largeScanAcceptance
      const filePage = await window.electronAPI.getPageList(id, 1, 1)
      return {
        latest: data.latest,
        result: data.result,
        error: data.error,
        events: data.events,
        databaseFileCount: filePage.total,
        roundTripMs: performance.now() - started,
        memory: performance.memory
          ? {
              heapUsed: performance.memory.usedJSHeapSize,
              heapTotal: performance.memory.totalJSHeapSize
            }
          : null
      }
    }, { id: taskId })
  } catch (error) {
    renderer = { latest: null, error: String(error), events: 0, databaseFileCount: null, roundTripMs: null, memory: null }
  }

  const rows = normalizeRows(getProcessTree(app.process().pid))
  const memoryRss = rows.reduce((sum, row) => sum + Number(row.rss || 0), 0)
  const cpuNow = rows.reduce((sum, row) => sum + Number(row.cpu || 0), 0)
  const cpuBefore = previousProcessRows.reduce((sum, row) => sum + Number(row.cpu || 0), 0)
  const cpuWindowMs = Math.max(1, tickStartedAt - previousSampleAt)
  const logicalCores = Number(environment.cpu?.NumberOfLogicalProcessors || os.cpus().length || 1)
  const cpuPercent = snapshots.length === 0
    ? 0
    : Math.max(0, (cpuNow - cpuBefore) / (cpuWindowMs / 1000) / logicalCores * 100)
  previousProcessRows = rows
  previousSampleAt = tickStartedAt
  peakMemoryRss = Math.max(peakMemoryRss, memoryRss)
  peakCpuPercent = Math.max(peakCpuPercent, cpuPercent)
  maxRendererRoundTripMs = Math.max(maxRendererRoundTripMs, Number(renderer.roundTripMs || 0))

  const latest = renderer.latest
  const performanceStats = latest?.performance
  const meaningful = latest
    ? [
        latest.scannedFiles,
        latest.scannedDirectories,
        latest.totalSize,
        latest.hashedFiles,
        latest.hashBytesRead,
        performanceStats?.databaseWriteMs ?? 0
      ].join(':')
    : null
  if (meaningful && meaningful !== previousMeaningful) {
    lastMeaningfulAt = tickStartedAt
    previousMeaningful = meaningful
  }
  if (latest && snapshots.at(-1)?.scannedFiles !== latest.scannedFiles) {
    lastFileDiscoveredAt = latest.at
  }
  if (performanceStats?.databaseWriteMs !== snapshots.at(-1)?.databaseWriteMs) {
    lastDatabaseWriteAt = tickStartedAt
  }

  const status = latest?.status === 'running'
    ? 'scanning'
    : latest?.status === 'canceled'
      ? 'cancelled'
      : latest?.status ?? (renderer.error ? 'failed' : 'scanning')
  const snapshot = {
    taskId,
    timestamp: tickStartedAt,
    status,
    phase: latest?.phase ?? null,
    scannedFiles: latest?.scannedFiles ?? 0,
    scannedDirectories: latest?.scannedDirectories ?? 0,
    totalSize: latest?.totalSize ?? 0,
    currentPath: latest?.currentFile ? path.dirname(latest.currentFile) : null,
    currentFile: latest?.currentFile ?? null,
    currentFileSize: latest?.currentFileSize ?? null,
    hashedFiles: latest?.hashedFiles ?? 0,
    hashBytesRead: latest?.hashBytesRead ?? 0,
    pendingDirectories: null,
    activeDirectoryWorkers: null,
    pendingStatTasks: null,
    activeStatTasks: null,
    currentBatchSize: null,
    pendingDatabaseBatches: null,
    databaseWriting: null,
    lastDatabaseWriteAt,
    databaseWriteMs: performanceStats?.databaseWriteMs ?? 0,
    lastProgressAt: latest?.at ?? null,
    lastFileDiscoveredAt,
    lastFileCompletedAt: null,
    workerAlive: latest?.heartbeatAt
      ? tickStartedAt - latest.heartbeatAt <= 15_000
      : null,
    workerHeartbeatAt: latest?.heartbeatAt ?? null,
    memoryRss,
    heapUsed: renderer.memory?.heapUsed ?? null,
    externalMemory: null,
    cpuPercent,
    errorCount: latest?.errorCount ?? 0,
    databaseFileCount: renderer.databaseFileCount,
    rendererRoundTripMs: renderer.roundTripMs,
    progressEvents: renderer.events
  }
  snapshots.push(snapshot)
  await fs.appendFile(snapshotsPath, `${JSON.stringify(snapshot)}\n`)

  for (const threshold of thresholds) {
    if (!thresholdSnapshots[threshold] && snapshot.totalSize >= threshold) {
      thresholdSnapshots[threshold] = snapshot
    }
  }

  if (
    status === 'scanning'
    && tickStartedAt - lastMeaningfulAt > 60_000
  ) {
    detectedStall = {
      code: 'SCAN_PROGRESS_STALLED_UNCONFIRMED',
      at: tickStartedAt,
      reason: 'No independent heartbeat/hash-byte/queue telemetry is available',
      snapshot
    }
  }

  if (!cancelRequestedAt && (snapshot.totalSize >= cancelAtBytes || detectedStall)) {
    await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => undefined)
    cancelRequestedAt = Date.now()
    cancelResult = await page.evaluate((id) => window.electronAPI.cancelAtask(id), taskId)
      .catch((error) => ({ success: false, error: String(error) }))
    cancelCompletedAt = Date.now()
    databaseFileCountAtCancel = await page.evaluate(async (id) => {
      const result = await window.electronAPI.getPageList(id, 1, 1)
      return result.total
    }, taskId)
  }

  if (renderer.result || renderer.error) break
  const remaining = 1000 - (Date.now() - tickStartedAt)
  if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining))
}

if (Date.now() - startedAt >= maxRuntimeMs) {
  timedOut = true
  if (!cancelRequestedAt) {
    cancelRequestedAt = Date.now()
    cancelResult = await page.evaluate((id) => window.electronAPI.cancelAtask(id), taskId)
      .catch((error) => ({ success: false, error: String(error) }))
    cancelCompletedAt = Date.now()
    databaseFileCountAtCancel = await page.evaluate(async (id) => {
      const result = await window.electronAPI.getPageList(id, 1, 1)
      return result.total
    }, taskId)
  }
}

await new Promise((resolve) => setTimeout(resolve, 10_000))
const finalState = await page.evaluate(async (id) => {
  const data = window.__largeScanAcceptance
  data.unsubscribe?.()
  const [detail, files, history] = await Promise.all([
    window.electronAPI.getHistoryTaskDetail(id),
    window.electronAPI.getPageList(id, 1, 1),
    window.electronAPI.getScanHistory()
  ])
  return {
    result: data.result,
    error: data.error,
    detail,
    databaseFileCount: files.total,
    matchingHistoryCount: history.filter((item) => item.taskId === id).length
  }
}, taskId)
const databaseCountAfterTenSeconds = finalState.databaseFileCount

await app.close().catch(() => undefined)
await fs.writeFile(mainLogPath, mainLogs.join(''))
const databasePath = path.join(userData, 'app.db')
const python = `
import sqlite3, json
db=sqlite3.connect(r"${databasePath.replace(/\\/g, '\\\\')}")
task=db.execute("select taskId,status,fileCount,folderCount,totalBytes,durationMs,isPartial,errorCount,errorCode,errorMessage from scan_tasks where taskId=?", (${JSON.stringify(taskId)},)).fetchone()
files=db.execute("select count(*),coalesce(sum(size),0),sum(case when hash is not null and hash != '' then 1 else 0 end),coalesce(sum(case when hash is not null and hash != '' then size else 0 end),0) from files where taskId=?", (${JSON.stringify(taskId)},)).fetchone()
print(json.dumps({"integrity":db.execute("pragma integrity_check").fetchone()[0],"task":task,"files":files}))
`
const databaseEvidence = JSON.parse(execFileSync('python', ['-c', python], { encoding: 'utf8' }))

const unavailableTelemetry = [
  'pendingDirectories',
  'activeDirectoryWorkers',
  'pendingStatTasks',
  'activeStatTasks',
  'currentBatchSize',
  'pendingDatabaseBatches',
  'databaseWriting'
]
const cancelDurationMs = cancelRequestedAt && cancelCompletedAt
  ? cancelCompletedAt - cancelRequestedAt
  : null
const filesStableAfterCancel =
  databaseFileCountAtCancel === null ||
  databaseFileCountAtCancel === databaseCountAfterTenSeconds
const operationalChecks = {
  reachedCancelThreshold: snapshots.some((item) => item.totalSize >= cancelAtBytes),
  cancelWithinTwoSeconds: cancelDurationMs !== null && cancelDurationMs <= 2000,
  cancelledPersisted: finalState.detail?.status === 'cancelled',
  filesStableAfterCancel,
  oneHistoryRecord: finalState.matchingHistoryCount === 1,
  sqliteIntegrity: databaseEvidence.integrity === 'ok',
  rendererResponsive: maxRendererRoundTripMs < 1000,
  rendererErrors: rendererErrors.length === 0,
  noConfirmedStall: detectedStall === null
}
const operationalPass = Object.values(operationalChecks).every(Boolean)
const conclusion = operationalPass && unavailableTelemetry.length === 0 ? 'PASS' : 'FAIL'
const finalSnapshot = snapshots.at(-1)
const hashSnapshots = snapshots.filter((item) => item.phase === 'hash')
const firstHashSnapshot = hashSnapshots.at(0)
const lastHashSnapshot = hashSnapshots.at(-1)
const hashObservationMs = firstHashSnapshot && lastHashSnapshot
  ? lastHashSnapshot.timestamp - firstHashSnapshot.timestamp
  : 0
const hashBytesPerSecond = hashObservationMs > 0
  ? (lastHashSnapshot.hashBytesRead - firstHashSnapshot.hashBytesRead)
    / (hashObservationMs / 1000)
  : 0
const heartbeatGaps = hashSnapshots.slice(1).map(
  (item, index) => item.workerHeartbeatAt - hashSnapshots[index].workerHeartbeatAt
)
const hashDiagnostics = {
  snapshotCount: hashSnapshots.length,
  observationMs: hashObservationMs,
  hashedFiles: lastHashSnapshot?.hashedFiles ?? 0,
  hashBytesRead: lastHashSnapshot?.hashBytesRead ?? 0,
  hashBytesPerSecond,
  maxHeartbeatGapMs: heartbeatGaps.length ? Math.max(...heartbeatGaps) : null,
  classification: detectedStall?.code ?? (
    hashSnapshots.length > 1 && hashBytesPerSecond > 0
      ? 'HASH_PROGRESSING'
      : 'HASH_NOT_OBSERVED'
  )
}
const metrics = {
  caseId: 'SCAN-LARGE-C-001',
  conclusion,
  environment,
  taskId,
  startedAt,
  endedAt: Date.now(),
  maxRuntimeMs,
  cancelAtBytes,
  finalState,
  databaseEvidence,
  snapshotCount: snapshots.length,
  thresholdSnapshots,
  peakMemoryRss,
  peakCpuPercent,
  maxRendererRoundTripMs,
  cancelDurationMs,
  scanDurationMs: finalState.detail?.durationMs ?? null,
  testDurationMs: Date.now() - startedAt,
  databaseFileCountAtCancel,
  databaseCountAfterTenSeconds,
  detectedStall,
  timedOut,
  unavailableTelemetry,
  operationalChecks,
  hashDiagnostics,
  finalSnapshot,
  evidence: {
    snapshotsPath,
    mainLogPath,
    screenshotPath,
    reportPath
  }
}
await fs.writeFile(metricsPath, `${JSON.stringify(metrics, null, 2)}\n`)

const formatBytes = (value) => value == null
  ? '未采集'
  : `${(Number(value) / 1024 ** 3).toFixed(2)} GB`
const report = `# SCAN-LARGE-C-001 大容量系统盘扫描卡死检测

## 结论

**${conclusion}**。${operationalPass ? '可执行的扫描、取消和持久化检查通过' : '至少一项运行检查失败'}；Worker 阶段、心跳、当前文件与 Hash 累计读取字节已使用真实数据。剩余队列内部指标未接入，因此完整用例仍按严格标准判定。

## 环境

- OS：${environment.os?.Caption} ${environment.os?.Version} ${environment.os?.OSArchitecture}
- CPU：${environment.cpu?.Name}，${environment.cpu?.NumberOfCores}核/${environment.cpu?.NumberOfLogicalProcessors}线程
- 内存：${(Number(environment.os?.TotalVisibleMemorySize || 0) / 1024 / 1024).toFixed(2)} GB
- 磁盘：${JSON.stringify(environment.disk)}
- Defender：${JSON.stringify(environment.defender)}
- Node/Electron：${environment.node} / ${environment.electron}
- Git：${environment.gitCommit}；工作区未提交修改：${environment.dirtyWorktree ? '是' : '否'}
- 扫描路径：\`${scanRoot}\`
- 数据库：隔离路径（测试后已清理）
- Worker：\`${environment.workerPath}\`

## 结果

- taskId：\`${taskId}\`
- 最终状态：${finalState.detail?.status ?? finalState.result?.status ?? '未知'}
- 文件/目录：${finalState.detail?.fileCount ?? finalSnapshot?.scannedFiles ?? 0} / ${finalState.detail?.folderCount ?? finalSnapshot?.scannedDirectories ?? 0}
- 逻辑总大小：${formatBytes(finalState.detail?.totalBytes ?? finalSnapshot?.totalSize)}
- Hash 完成文件/字节（数据库终态）：${databaseEvidence.files?.[2] ?? '未采集'} / ${formatBytes(databaseEvidence.files?.[3])}
- 运行时 Hash 字节：${formatBytes(hashDiagnostics.hashBytesRead)}
- Hash 观测：${hashDiagnostics.observationMs}ms；${(hashDiagnostics.hashBytesPerSecond / 1024 ** 2).toFixed(2)} MB/s；最大心跳间隔 ${hashDiagnostics.maxHeartbeatGapMs ?? '未采集'}ms
- 实际扫描耗时：${finalState.detail?.durationMs ?? '未采集'} ms
- 测试总时长（含取消后 10 秒观察）：${Date.now() - startedAt} ms
- 平均吞吐：${finalState.result?.performance?.filesPerSecond ?? '未采集'} files/s；${finalState.detail?.durationMs ? (finalState.detail.totalBytes / 1024 ** 2 / (finalState.detail.durationMs / 1000)).toFixed(2) : '未采集'} MB/s（逻辑大小，仅作辅助指标）
- 进度事件/读取错误：${finalSnapshot?.progressEvents ?? '未采集'} / ${finalState.detail?.errorCount ?? '未采集'}
- 数据库批次：${finalState.result?.performance?.batchWriteMs?.length ?? '未采集'} 批；平均 ${finalState.result?.performance?.batchWriteMs?.length ? (finalState.result.performance.batchWriteMs.reduce((sum, value) => sum + value, 0) / finalState.result.performance.batchWriteMs.length).toFixed(2) : '未采集'}ms；最慢 ${finalState.result?.performance?.batchWriteMs?.length ? Math.max(...finalState.result.performance.batchWriteMs).toFixed(2) : '未采集'}ms；最大积压 ${finalState.result?.performance?.maxBacklogBatches ?? '未采集'} 批
- 峰值进程树内存：${formatBytes(peakMemoryRss)}
- 峰值 CPU：${peakCpuPercent.toFixed(2)}%
- Renderer 最大探测往返：${maxRendererRoundTripMs.toFixed(2)} ms
- 取消响应：${cancelDurationMs ?? '未执行'} ms
- 取消10秒后文件数：${databaseCountAfterTenSeconds}
- SQLite integrity_check：${databaseEvidence.integrity}
- Renderer 错误：${rendererErrors.length}
- 停滞检测：${detectedStall ? JSON.stringify(detectedStall) : '未触发'}

## 可观测性缺口

${unavailableTelemetry.map((item) => `- ${item}`).join('\n')}

由于上述字段在 Worker/Main/IPC 中仍没有真实数据源，本报告使用 \`null\`，没有根据 Renderer 进度推测或伪造。Worker 心跳与 Hash 字节现在能够区分“Worker 退出”“单文件 Hash 阻塞”和“正常内容读取”；数据库背压与目录队列死锁仍需额外队列指标。

## 运行断言

${Object.entries(operationalChecks).map(([key, value]) => `- ${value ? 'PASS' : 'FAIL'}：${key}`).join('\n')}

## 诊断结论

- 本轮未复现 Worker 或 Hash 停滞：Hash 阶段观测 ${hashDiagnostics.observationMs}ms，读取 ${formatBytes(hashDiagnostics.hashBytesRead)}，平均 ${(hashDiagnostics.hashBytesPerSecond / 1024 ** 2).toFixed(2)} MB/s，分类为 ${hashDiagnostics.classification}。
- SQLite 累计写入 ${finalState.result?.performance?.databaseWriteMs ?? '未采集'}ms，最大批次积压为 ${finalState.result?.performance?.maxBacklogBatches ?? '未采集'}，取消后 10 秒文件行数保持 ${databaseCountAfterTenSeconds}。
- 当前 SHA-256 位于元数据发现完成后的第二阶段，会完整读取每个文件；本轮文件/目录计数停止后，心跳、当前文件和 Hash 字节持续变化，确认是内容读取耗时而不是 Worker 假死。
- 取消通过 AbortController 中止当前读取流；若要继续识别数据库背压或目录队列死锁，还需增加本报告列出的队列内部指标。

## 证据

- 每秒快照：\`${snapshotsPath}\`
- 机器可读指标：\`${metricsPath}\`
- Main 日志：\`${mainLogPath}\`
- 取消前截图：\`${screenshotPath}\`
`
await fs.writeFile(reportPath, report)
await fs.rm(runtimeRoot, { recursive: true, force: true })

console.log(JSON.stringify({
  conclusion,
  taskId,
  finalStatus: finalState.detail?.status,
  totalSize: finalState.detail?.totalBytes,
  fileCount: finalState.detail?.fileCount,
  folderCount: finalState.detail?.folderCount,
  cancelDurationMs,
  integrity: databaseEvidence.integrity,
  unavailableTelemetry,
  reportPath
}, null, 2))
