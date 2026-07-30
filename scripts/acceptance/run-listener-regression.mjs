import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const runtimeModules = process.env.ACCEPTANCE_NODE_MODULES
const require = createRequire(runtimeModules
  ? path.join(runtimeModules, '_listener-acceptance.cjs')
  : import.meta.url)
const electronDriver = require('playwright')._electron
const tempRoot = path.join(os.tmpdir(), `localflow-listener-${Date.now()}`)
const userData = path.join(tempRoot, 'user-data')
const successRoot = path.join(tempRoot, 'success')
const cancelRoot = path.join(tempRoot, 'cancel')
const outputPath = path.join(
  projectRoot,
  'docs',
  'acceptance',
  'localflow-issue-007-regression-report.md'
)
await Promise.all([
  fs.mkdir(userData, { recursive: true }),
  fs.mkdir(successRoot, { recursive: true }),
  fs.mkdir(cancelRoot, { recursive: true }),
  fs.mkdir(path.dirname(outputPath), { recursive: true })
])

for (let index = 0; index < 100; index += 1) {
  await fs.writeFile(path.join(successRoot, `file-${index}.txt`), `listener-${index}`)
}
for (let start = 0; start < 3000; start += 200) {
  await Promise.all(Array.from({ length: 200 }, (_, offset) => {
    const index = start + offset
    return fs.writeFile(path.join(cancelRoot, `file-${index}.txt`), Buffer.alloc(4096, index % 251))
  }))
}

const executablePath = path.join(
  projectRoot,
  'node_modules',
  'electron',
  'dist',
  'electron.exe'
)
const app = await electronDriver.launch({
  executablePath,
  args: ['.', '--no-sandbox', `--user-data-dir=${userData}`],
  cwd: projectRoot
})
const page = await app.firstWindow()
await page.waitForLoadState('domcontentloaded')

const runtime = await page.evaluate(async ({ missingBase }) => {
  const api = window.electronAPI
  let sequence = 0
  const triggerFailure = async (label) => {
    const taskId = `listener-${label}-${Date.now()}-${sequence++}`
    try {
      await api.createAtask(`${missingBase}-${taskId}`, taskId)
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 25))
    return taskId
  }
  const results = {}

  const typeUnsubscribe = api.onScanProgress(() => undefined)
  results.returnType = typeof typeUnsubscribe
  typeUnsubscribe()

  let normalCount = 0
  const unsubscribeNormal = api.onScanProgress(() => { normalCount += 1 })
  await triggerFailure('normal')
  unsubscribeNormal()
  results.normalCount = normalCount

  let cancelledCount = 0
  const unsubscribeCancelled = api.onScanProgress(() => { cancelledCount += 1 })
  unsubscribeCancelled()
  await triggerFailure('cancelled')
  results.cancelledCount = cancelledCount

  let repeatedCancelError = ''
  const unsubscribeTwice = api.onScanProgress(() => undefined)
  try {
    unsubscribeTwice()
    unsubscribeTwice()
  } catch (error) {
    repeatedCancelError = String(error)
  }
  results.repeatedCancelError = repeatedCancelError

  let oldCount = 0
  let newCount = 0
  const unsubscribeOld = api.onScanProgress(() => { oldCount += 1 })
  unsubscribeOld()
  const unsubscribeNew = api.onScanProgress(() => { newCount += 1 })
  await triggerFailure('reregister')
  unsubscribeNew()
  results.reregister = { oldCount, newCount }

  let callbackA = 0
  let callbackB = 0
  const unsubscribeA = api.onScanProgress(() => { callbackA += 1 })
  const unsubscribeB = api.onScanProgress(() => { callbackB += 1 })
  unsubscribeA()
  await triggerFailure('independent')
  unsubscribeB()
  results.independent = { callbackA, callbackB }

  const element = document.querySelector('#app')
  const pinia = element?.__vue_app__?.config.globalProperties.$pinia
  const store = pinia?._s.get('scan')
  if (!store) throw new Error('Scan Store is not initialized at application level')

  store.activeTask = null
  let duplicateMutations = 0
  const duplicateTaskId = `listener-store-duplicate-${Date.now()}`
  const stopDuplicate = store.$subscribe((_mutation, state) => {
    if (state.activeTask?.taskId === duplicateTaskId) duplicateMutations += 1
  }, { flush: 'sync' })
  store.registerScanProgressListener()
  store.registerScanProgressListener()
  try {
    await api.createAtask(`${missingBase}-${duplicateTaskId}`, duplicateTaskId)
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 25))
  stopDuplicate()
  results.storeDuplicateMutations = duplicateMutations

  store.disposeScanProgressListener()
  store.activeTask = null
  const disposedTaskId = `listener-store-disposed-${Date.now()}`
  try {
    await api.createAtask(`${missingBase}-${disposedTaskId}`, disposedTaskId)
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 25))
  results.storeDisposedReceived = store.activeTask?.taskId === disposedTaskId

  store.registerScanProgressListener()
  store.activeTask = null
  const restoredTaskId = `listener-store-restored-${Date.now()}`
  try {
    await api.createAtask(`${missingBase}-${restoredTaskId}`, restoredTaskId)
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 25))
  results.storeRestoredReceived = store.activeTask?.taskId === restoredTaskId

  window.location.hash = '#/activity'
  await new Promise((resolve) => setTimeout(resolve, 25))
  window.location.hash = '#/'
  await new Promise((resolve) => setTimeout(resolve, 25))
  store.activeTask = null
  const routeTaskId = `listener-route-${Date.now()}`
  let routeMutations = 0
  const stopRoute = store.$subscribe((_mutation, state) => {
    if (state.activeTask?.taskId === routeTaskId) routeMutations += 1
  }, { flush: 'sync' })
  try {
    await api.createAtask(`${missingBase}-${routeTaskId}`, routeTaskId)
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 25))
  stopRoute()
  results.routeMutations = routeMutations

  return results
}, { missingBase: path.join(tempRoot, 'missing') })

const success = await page.evaluate(async ({ rootPath, taskId }) => {
  let events = 0
  const unsubscribe = window.electronAPI.onScanProgress((progress) => {
    if (progress.taskId === taskId) events += 1
  })
  const result = await window.electronAPI.createAtask(rootPath, taskId)
  unsubscribe()
  return { status: result.status, successCount: result.successCount, events }
}, { rootPath: successRoot, taskId: `listener-success-${Date.now()}` })

const cancelled = await page.evaluate(async ({ rootPath, taskId }) => {
  const scan = window.electronAPI.createAtask(rootPath, taskId)
  await new Promise((resolve) => setTimeout(resolve, 20))
  const cancel = await window.electronAPI.cancelAtask(taskId)
  const result = await scan
  const detail = await window.electronAPI.getHistoryTaskDetail(taskId)
  return { cancelStatus: cancel.status, resultStatus: result.status, historyStatus: detail?.status }
}, { rootPath: cancelRoot, taskId: `listener-cancel-${Date.now()}` })

const failureTaskId = `listener-failure-${Date.now()}`
try {
  await page.evaluate(
    ({ rootPath, taskId }) => window.electronAPI.createAtask(rootPath, taskId),
    { rootPath: path.join(tempRoot, 'missing-final'), taskId: failureTaskId }
  )
} catch {}
const failed = await page.evaluate(
  (taskId) => window.electronAPI.getHistoryTaskDetail(taskId),
  failureTaskId
)

const preloadSource = await fs.readFile(path.join(projectRoot, 'electron', 'preload.ts'), 'utf8')
const mainSource = await fs.readFile(path.join(projectRoot, 'src', 'main.ts'), 'utf8')
const storeSource = await fs.readFile(path.join(projectRoot, 'src', 'stores', 'scan.ts'), 'utf8')
const checks = [
  ['LISTENER-001', '返回值类型', runtime.returnType === 'function', runtime.returnType],
  ['LISTENER-002', '单次事件只回调一次', runtime.normalCount === 1, runtime.normalCount],
  ['LISTENER-003', '取消订阅后不再接收', runtime.cancelledCount === 0, runtime.cancelledCount],
  ['LISTENER-004', '重复取消幂等', runtime.repeatedCancelError === '', runtime.repeatedCancelError || '无异常'],
  ['LISTENER-005', 'Store重复注册只保留一个', runtime.storeDuplicateMutations === 1, runtime.storeDuplicateMutations],
  ['LISTENER-006', '释放后重新注册', !runtime.storeDisposedReceived && runtime.storeRestoredReceived, JSON.stringify({ disposed: runtime.storeDisposedReceived, restored: runtime.storeRestoredReceived })],
  ['LISTENER-007', '独立监听互不影响', runtime.independent.callbackA === 0 && runtime.independent.callbackB === 1, JSON.stringify(runtime.independent)],
  ['LISTENER-008', '路由切换/HMR生命周期', runtime.routeMutations === 1 && mainSource.includes('import.meta.hot.dispose') && mainSource.includes('disposeScanProgressListener'), `${runtime.routeMutations}; hot.dispose=${mainSource.includes('import.meta.hot.dispose')}`],
  ['LISTENER-009', '相同listener引用移除', preloadSource.includes('removeListener(IPC_CHANNELS.FILE_SCAN, listener)') && !preloadSource.includes('removeAllListeners'), 'removeListener=yes, removeAllListeners=no'],
  ['LISTENER-010', 'Store持有非响应式unsubscribe', storeSource.includes('let unsubscribeScanProgress') && storeSource.includes('unsubscribeScanProgress?.()'), 'module-local unsubscribe'],
  ['SCAN-SUCCESS', '扫描成功回归', success.status === 'completed' && success.successCount === 100 && success.events > 0, JSON.stringify(success)],
  ['SCAN-CANCEL', '扫描取消回归', cancelled.cancelStatus === 'cancelled' && cancelled.resultStatus === 'canceled' && cancelled.historyStatus === 'cancelled', JSON.stringify(cancelled)],
  ['SCAN-FAILED', '扫描失败回归', failed?.status === 'failed' && failed?.errorCode === 'ROOT_NOT_FOUND', JSON.stringify({ status: failed?.status, code: failed?.errorCode })]
].map(([id, scenario, passed, actual]) => ({ id, scenario, passed, actual }))

await app.close()
const databasePath = path.join(userData, 'app.db')
const python = `
import sqlite3
db=sqlite3.connect(r"${databasePath.replace(/\\/g, '\\\\')}")
print(db.execute("PRAGMA integrity_check").fetchone()[0])
`
const integrity = execFileSync('python', ['-c', python], { encoding: 'utf8' }).trim()
checks.push({
  id: 'DB-INTEGRITY',
  scenario: '监听回归后数据库完整性',
  passed: integrity === 'ok',
  actual: integrity
})

const passed = checks.filter((item) => item.passed).length
const report = `# LocalFlow ISSUE-007 监听生命周期回归报告

## 结论

${passed === checks.length ? '**通过**' : '**不通过**'}：${passed}/${checks.length} 项通过。

| 用例 | 场景 | 实际 | 结果 |
| --- | --- | --- | --- |
${checks.map((item) => `| ${item.id} | ${item.scenario} | ${String(item.actual).replace(/\|/g, '\\|')} | ${item.passed ? 'PASS' : 'FAIL'} |`).join('\n')}

## 生命周期

- Preload 为每次注册创建唯一 listener，并返回幂等的 \`removeListener(channel, listener)\` 闭包。
- Store 在应用级持有非响应式 unsubscribe；重复注册先释放旧监听，dispose 可重复调用。
- Renderer 启动时注册，\`beforeunload\` 和 Vite \`hot.dispose\` 时释放；页面不再注册同一监听。
- 未使用 \`removeAllListeners\`，独立 callback 不受其他取消操作影响。
`
await fs.writeFile(outputPath, report)
await fs.rm(tempRoot, { recursive: true, force: true })

console.log(JSON.stringify({
  passed,
  total: checks.length,
  success,
  cancelled,
  failed: { status: failed?.status, code: failed?.errorCode },
  integrity,
  outputPath
}, null, 2))
