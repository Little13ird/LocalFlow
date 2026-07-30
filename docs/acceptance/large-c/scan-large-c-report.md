# SCAN-LARGE-C-001 大容量系统盘扫描卡死检测

## 结论

**FAIL（完整用例） / PASS（Hash 停滞诊断）**。本轮为进入 Hash 阶段而主动关闭 20GB 自动取消阈值，因此 `reachedCancelThreshold` 不适用；Worker 阶段、心跳、当前文件和 Hash 累计读取字节均为真实数据。剩余队列内部指标未接入，完整用例仍按严格标准判定 FAIL。

## 环境

- OS：Microsoft Windows 11 专业版 10.0.26200 64 位
- CPU：AMD Ryzen 5 5600 6-Core Processor              ，6核/12线程
- 内存：15.92 GB
- 磁盘：{"FriendlyName":"ZHITAI TiPlus7100s 1TB","MediaType":"SSD","BusType":"NVMe","Size":1024209543168}
- Defender：{"AntivirusEnabled":true,"RealTimeProtectionEnabled":true,"AntivirusSignatureLastUpdated":"/Date(1785382275000)/"}
- Node/Electron：v20.20.2 / 30.5.1
- Git：112a680b0f669d59e9dc9e7ae5748ad791e5f9d9；工作区未提交修改：是
- 扫描路径：`C:\`
- 数据库：隔离路径（测试后已清理）
- Worker：`D:\my\electron-vite-project\dist-electron\scanWorker.js`

## 结果

- taskId：`scan-large-c-1785408977981`
- 最终状态：cancelled
- 文件/目录：391079 / 87454
- 逻辑总大小：84.95 GB
- Hash 完成文件/字节（数据库终态）：21987 / 10.70 GB
- 运行时 Hash 字节：10.70 GB
- Hash 观测：96,426ms；113.65 MB/s；最大心跳间隔 2,264ms
- 实际扫描耗时：120735 ms
- 测试总时长（含取消后 10 秒观察）：132320 ms
- 平均吞吐：3241.76 files/s；720.49 MB/s（逻辑大小，仅作辅助指标）
- 进度事件/读取错误：649 / 433
- 数据库批次：827 批；平均 6.27ms；最慢 37.80ms；最大积压 1 批
- 峰值进程树内存：0.55 GB
- 峰值 CPU：28.92%
- Renderer 最大探测往返：112.40 ms
- 取消响应：187 ms
- 取消10秒后文件数：391079
- SQLite integrity_check：ok
- Renderer 错误：0
- 停滞检测：未触发

## 可观测性缺口

- pendingDirectories
- activeDirectoryWorkers
- pendingStatTasks
- activeStatTasks
- currentBatchSize
- pendingDatabaseBatches
- databaseWriting

上述队列字段仍没有真实数据源，因此继续使用 `null`。Worker 心跳与 Hash 字节现已能够区分“Worker 退出”“单文件 Hash 阻塞”和“正常内容读取”；数据库背压与目录队列死锁仍需额外队列指标。

## 运行断言

- N/A：reachedCancelThreshold（本轮为观察 Hash 阶段，阈值主动设为 1PB）
- PASS：cancelWithinTwoSeconds
- PASS：cancelledPersisted
- PASS：filesStableAfterCancel
- PASS：oneHistoryRecord
- PASS：sqliteIntegrity
- PASS：rendererResponsive
- PASS：rendererErrors
- PASS：noConfirmedStall

## 诊断结论

- 本轮没有复现 Worker 或 Hash 停滞：Hash 阶段连续观测 96.43 秒，读取 10.70 GB、完成 21,869 个文件，平均 113.65 MB/s，分类为 `HASH_PROGRESSING`。
- SQLite 累计写入 5183.75ms，最大批次积压为 1，取消后 10 秒文件行数保持 391079。
- 文件/目录计数在元数据结束后保持不变，但 Worker 心跳、`currentFile`、`hashedFiles` 和 `hashBytesRead` 持续变化，确认用户看到的“几十 GB 后不动”是全量 SHA-256 内容读取耗时，并非 Worker 阻塞或特殊文件流挂起。
- 120 秒上限触发取消后，当前读取流由 AbortController 中止；187ms 内进入 `cancelled`，取消后数据库不再增长。

## 证据

- 每秒快照：`D:\my\electron-vite-project\docs\acceptance\large-c\scan-large-c-snapshots.jsonl`
- 机器可读指标：`D:\my\electron-vite-project\docs\acceptance\large-c\scan-large-c-metrics.json`
- Main 日志：`D:\my\electron-vite-project\docs\acceptance\large-c\scan-large-c-main.log`
- 取消前截图：`D:\my\electron-vite-project\docs\acceptance\large-c\scan-large-c-before-cancel.png`
