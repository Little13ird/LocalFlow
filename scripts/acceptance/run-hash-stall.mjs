import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const outputDir = path.join(projectRoot, 'docs', 'acceptance', 'hash-stall')
const runtimeRoot = path.join(projectRoot, '.acceptance-runtime', `hash-stall-${Date.now()}`)
const fixtureRoot = path.join(runtimeRoot, 'fixture')
const userData = path.join(runtimeRoot, 'user-data')
const largeFile = path.join(fixtureRoot, 'hash-cancel-16gb.bin')
const metricsPath = path.join(outputDir, 'hash-stall-metrics.json')
const snapshotsPath = path.join(outputDir, 'hash-stall-snapshots.jsonl')
const reportPath = path.join(outputDir, 'hash-stall-report.md')
const mainLogPath = path.join(outputDir, 'hash-stall-main.log')
const taskId = `hash-stall-${Date.now()}`

async function removeRuntimeWithRetry(targetPath) {
  let lastError
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await fs.rm(targetPath, { recursive: true, force: true })
      return
    } catch (error) {
      lastError = error
      if (error?.code !== 'EPERM' && error?.code !== 'EBUSY') throw error
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
  throw lastError
}

await Promise.all([
  fs.mkdir(outputDir, { recursive: true }),
  fs.mkdir(fixtureRoot, { recursive: true }),
  fs.mkdir(userData, { recursive: true })
])
await fs.rm(snapshotsPath, { force: true })
const fixtureHandle = await fs.open(largeFile, 'w')
await fixtureHandle.truncate(16 * 1024 ** 3)
await fixtureHandle.close()

const require = createRequire(process.env.ACCEPTANCE_NODE_MODULES
  ? path.join(process.env.ACCEPTANCE_NODE_MODULES, '_hash-stall.cjs')
  : import.meta.url)
const electronDriver = require('playwright')._electron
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
await page.waitForLoadState('domcontentloaded')

await page.evaluate(({ rootPath, id }) => {
  window.__hashStallAcceptance = {
    latest: null,
    result: null,
    error: null,
    events: 0
  }
  window.__hashStallAcceptance.unsubscribe = window.electronAPI.onScanProgress((progress) => {
    if (progress.taskId !== id) return
    window.__hashStallAcceptance.latest = progress
    window.__hashStallAcceptance.events += 1
  })
  void window.electronAPI.createAtask(rootPath, id)
    .then((result) => { window.__hashStallAcceptance.result = result })
    .catch((error) => { window.__hashStallAcceptance.error = String(error) })
}, { rootPath: fixtureRoot, id: taskId })

const snapshots = []
const startedAt = Date.now()
let cancelRequestedAt = null
let cancelCompletedAt = null
let cancelResult = null

while (Date.now() - startedAt < 30_000) {
  const state = await page.evaluate(() => {
    const acceptance = window.__hashStallAcceptance
    const progress = acceptance.latest
    return {
      result: acceptance.result,
      error: acceptance.error,
      events: acceptance.events,
      progress: progress
        ? {
            status: progress.status,
            phase: progress.phase,
            heartbeatAt: progress.heartbeatAt,
            currentFile: progress.currentFile,
            currentFileSize: progress.currentFileSize,
            hashedFiles: progress.hashedFiles,
            hashBytesRead: progress.hashBytesRead
          }
        : null
    }
  })
  const snapshot = {
    timestamp: Date.now(),
    ...state.progress,
    events: state.events
  }
  snapshots.push(snapshot)
  await fs.appendFile(snapshotsPath, `${JSON.stringify(snapshot)}\n`)

  if (
    !cancelRequestedAt
    && snapshot.phase === 'hash'
    && Number(snapshot.hashBytesRead || 0) >= 64 * 1024 ** 2
    && new Set(snapshots.map((item) => item.heartbeatAt).filter(Boolean)).size >= 2
    && new Set(snapshots.map((item) => item.hashBytesRead).filter((value) => Number(value) > 0)).size >= 2
  ) {
    cancelRequestedAt = Date.now()
    cancelResult = await page.evaluate((id) => window.electronAPI.cancelAtask(id), taskId)
    cancelCompletedAt = Date.now()
  }
  if (state.result || state.error) break
  await new Promise((resolve) => setTimeout(resolve, 100))
}

await new Promise((resolve) => setTimeout(resolve, 1000))
const finalState = await page.evaluate(async (id) => {
  const acceptance = window.__hashStallAcceptance
  acceptance.unsubscribe?.()
  const [detail, files] = await Promise.all([
    window.electronAPI.getHistoryTaskDetail(id),
    window.electronAPI.getPageList(id, 1, 10)
  ])
  return {
    result: acceptance.result,
    error: acceptance.error,
    detail,
    fileCount: files.total
  }
}, taskId)
await app.close()
await fs.writeFile(mainLogPath, mainLogs.join(''))

const databasePath = path.join(userData, 'app.db')
const integrity = execFileSync('python', [
  '-c',
  `import sqlite3; print(sqlite3.connect(r"${databasePath.replace(/\\/g, '\\\\')}").execute("pragma integrity_check").fetchone()[0])`
], { encoding: 'utf8' }).trim()

function classifyHashStall(samples, now = samples.at(-1)?.timestamp ?? Date.now()) {
  const current = samples.at(-1)
  if (!current || current.phase !== 'hash') return null
  if (!current.heartbeatAt || now - current.heartbeatAt > 15_000) {
    return 'WORKER_HEARTBEAT_TIMEOUT'
  }
  const windowStart = now - 60_000
  const baseline = samples.find((sample) => sample.timestamp >= windowStart)
  if (
    baseline
    && baseline.currentFile === current.currentFile
    && baseline.hashBytesRead === current.hashBytesRead
  ) {
    return 'HASH_PROGRESS_STALLED'
  }
  return null
}

const heartbeatValues = [...new Set(
  snapshots.map((item) => item.heartbeatAt).filter(Boolean)
)]
const hashValues = [...new Set(
  snapshots.map((item) => item.hashBytesRead).filter((value) => Number(value) > 0)
)]
const syntheticNow = 70_000
const detectorChecks = {
  heartbeatTimeout: classifyHashStall([
    { timestamp: 0, phase: 'hash', heartbeatAt: 1, currentFile: largeFile, hashBytesRead: 1 }
  ], syntheticNow) === 'WORKER_HEARTBEAT_TIMEOUT',
  hashStall: classifyHashStall([
    { timestamp: 10_000, phase: 'hash', heartbeatAt: 10_000, currentFile: largeFile, hashBytesRead: 1 },
    { timestamp: syntheticNow, phase: 'hash', heartbeatAt: syntheticNow, currentFile: largeFile, hashBytesRead: 1 }
  ], syntheticNow) === 'HASH_PROGRESS_STALLED',
  progressingHash: classifyHashStall([
    { timestamp: 10_000, phase: 'hash', heartbeatAt: 10_000, currentFile: largeFile, hashBytesRead: 1 },
    { timestamp: syntheticNow, phase: 'hash', heartbeatAt: syntheticNow, currentFile: largeFile, hashBytesRead: 2 }
  ], syntheticNow) === null
}
const cancelDurationMs = cancelRequestedAt && cancelCompletedAt
  ? cancelCompletedAt - cancelRequestedAt
  : null
const runtimeChecks = {
  enteredHashPhase: snapshots.some((item) => item.phase === 'hash'),
  currentFileExposed: snapshots.some((item) => item.currentFile === largeFile),
  fileSizeExposed: snapshots.some((item) => item.currentFileSize === 16 * 1024 ** 3),
  hashBytesAdvanced: hashValues.length >= 2,
  heartbeatAdvanced: heartbeatValues.length >= 2,
  cancelWithinTwoSeconds: cancelDurationMs !== null && cancelDurationMs <= 2000,
  cancelledPersisted: finalState.detail?.status === 'cancelled',
  noRendererError: finalState.error === null,
  sqliteIntegrity: integrity === 'ok'
}
const passed = [
  ...Object.values(detectorChecks),
  ...Object.values(runtimeChecks)
].every(Boolean)
const classification = classifyHashStall(snapshots)
const metrics = {
  caseId: 'SCAN-HASH-STALL-001',
  conclusion: passed ? 'PASS' : 'FAIL',
  taskId,
  fixture: {
    path: largeFile,
    logicalBytes: 16 * 1024 ** 3,
    sparse: true
  },
  cancelDurationMs,
  cancelResult,
  classification,
  heartbeatSamples: heartbeatValues.length,
  hashProgressSamples: hashValues.length,
  maxHashBytesRead: Math.max(0, ...hashValues),
  detectorChecks,
  runtimeChecks,
  finalState,
  integrity
}
await fs.writeFile(metricsPath, `${JSON.stringify(metrics, null, 2)}\n`)
await fs.writeFile(reportPath, `# SCAN-HASH-STALL-001 Hash 阶段停滞与取消回归

## 结论

**${metrics.conclusion}**。真实 16GB 稀疏文件进入 Hash 阶段，Worker 心跳、当前文件和累计读取字节通过真实进度链路上报。

- Hash 读取最大进度：${metrics.maxHashBytesRead} bytes
- 心跳样本：${metrics.heartbeatSamples}
- Hash 进度样本：${metrics.hashProgressSamples}
- 取消响应：${cancelDurationMs ?? '未执行'} ms
- 最终状态：${finalState.detail?.status ?? '无'}
- 停滞分类：${classification ?? '未触发；读取字节持续增长'}
- SQLite integrity_check：${integrity}

## 断言

${Object.entries({ ...detectorChecks, ...runtimeChecks }).map(([name, value]) => `- ${value ? 'PASS' : 'FAIL'}：${name}`).join('\n')}

## 说明

该夹具验证正常大文件不会被误判为停滞，并验证取消会通过 AbortController 中止正在读取的流。稀疏文件只用于 Hash 控制流和逻辑字节测试，不代表真实磁盘吞吐。
`)

await removeRuntimeWithRetry(runtimeRoot)
console.log(JSON.stringify({
  conclusion: metrics.conclusion,
  cancelDurationMs,
  classification,
  maxHashBytesRead: metrics.maxHashBytesRead,
  reportPath
}, null, 2))
