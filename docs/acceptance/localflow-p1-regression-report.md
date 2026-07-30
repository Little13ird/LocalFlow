# LocalFlow P1 针对性回归报告

## 结论

**通过**：11/11 个 P1 针对性用例通过。

## 修复验证

| 用例 | 场景 | 预期 | 实际 | 结果 | 证据 |
| --- | --- | --- | --- | --- | --- |
| ROOT-001 | 空字符串路径 | failed/INVALID_ROOT_PATH，不启动Worker | failed/INVALID_ROOT_PATH, files=0, workerEvents=0 | PASS | root-empty-1785415175972 |
| ROOT-002 | 不存在路径 | failed/ROOT_NOT_FOUND，不启动Worker | failed/ROOT_NOT_FOUND, files=0, workerEvents=0 | PASS | root-missing-1785415176049 |
| ROOT-003 | 文件路径而非目录 | failed/ROOT_NOT_DIRECTORY，不启动Worker | failed/ROOT_NOT_DIRECTORY, files=0, workerEvents=0 | PASS | root-file-1785415176109 |
| ROOT-004 | 无读取权限目录 | failed/ROOT_PERMISSION_DENIED，不启动Worker | failed/ROOT_PERMISSION_DENIED, files=0, workerEvents=0 | PASS | root-permission-1785415176168 |
| ROOT-005 | 启动前目录被删除 | failed/ROOT_NOT_FOUND且无文件快照 | failed/ROOT_NOT_FOUND, files=0, rejected=true | PASS | root-removed-1785415176230 |
| TASKID-001 | 正常唯一 taskId | 正常完成且数据准确 | completed, files=100 | PASS | accept-duplicate-id-1785415183888 |
| TASKID-002 | 顺序提交相同 taskId | 第二次DUPLICATE_TASK_ID且旧数据不变 | Error: page.evaluate: Error: Error invoking remote method 'file:file-scan': Error: DUPLICATE_TASK_ID: 扫描任务 ID 已存在, rows=100, bytes=51200, history=1 | PASS | accept-duplicate-id-1785415183888 |
| TASKID-003 | 并发提交相同 taskId | 一个完成、一个DUPLICATE_TASK_ID | fulfilled=1, rejected=1, files=100, history=1 | PASS | accept-concurrent-duplicate-1785415185321 |
| TASKID-004 | 重新扫描相同目录 | 两个新taskId且数据隔离 | accept-rescan-first-1785415185386/accept-rescan-second-1785415185386, files=100/100 | PASS | accept-rescan-first-1785415185386, accept-rescan-second-1785415185386 |
| TASKID-005 | 取消后重新扫描 | 新taskId完成且旧任务保持取消 | old=cancelled, new=completed, files=100 | PASS | accept-cancel-1785415186813, accept-after-cancel-1785415187399 |
| TASKID-006 | 失败后重试 | 新taskId完成且不覆盖失败记录 | old=failed/ROOT_NOT_FOUND, new=completed, files=1 | PASS | accept-retry-failed-1785415188108, accept-retry-success-1785415188175 |

## 基础回归

| 用例 | 场景 | 实际 | 结果 |
| --- | --- | --- | --- |
| SCAN-EMPTY | empty 数据正确性 | 0/1/0 | PASS |
| SCAN-DEEP | deep 数据正确性 | 1000/111/260500 | PASS |
| SETTINGS-003 | 100MB 大文件边界 | 2: above.bin,equal.bin | PASS |
| SCAN-005 | 根目录不存在 | failed, ROOT_NOT_FOUND | PASS |
| CANCEL-001 | 真实停止 | 8.99ms, cancelled/cancelled | PASS |
| PERF-dense-10000 | dense-10000 3轮 | 4843.05ms, 3509.99ms, 4073.91ms | PASS |
| SETTINGS-004 | 历史持久层裁剪 | 20->5 | PASS |
| HISTORY-UI | 真实列表渲染 | {"rows":5,"horizontal":false,"title":"任务历史"} | PASS |
| DETAIL-001 | 按taskId刷新读取 | stress-dense-5-1785415275235 | PASS |
| DB-INTEGRITY | SQLite完整性 | ok | PASS |

## 数据库保护

- `scan_tasks.taskId` 继续使用主键唯一约束。
- 任务创建改为单一事务中的纯 INSERT；冲突返回 `DUPLICATE_TASK_ID`，不会覆盖旧任务或启动第二个 Worker。
- 完成和失败终态更新必须命中一条仍为 `running` 的任务，否则拒绝终态写入。
- SQLite `integrity_check`：ok。

## SHA-256 现状

- 用途：`fileScanner.ts` 调用 `fileHash.ts`，与上一条已完成快照比较并写入 `hash/changeState`，区分 baseline、unchanged、modified。
- 读取范围：`createReadStream` 会读取完整文件内容；当前扫描完成会等待哈希阶段结束。
- 核心影响：文件数、目录数和逻辑大小来自元数据阶段，但哈希失败会删除该文件的任务快照并调整成功/失败统计。
- 可选性：若未来将增量变化识别独立为第二阶段，可延迟或设为可选；本轮未改变策略。
- 删除风险：会失去内容级变更判断、已持久化 hash 和 changeState 语义，并改变哈希失败时的当前统计口径。

## 构建检查

- TypeScript：由本轮命令单独验证。
- 生产构建：由本轮命令单独验证。
