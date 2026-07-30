# LocalFlow 扫描项目验收报告

## 1. 验收结论

**有条件通过**。P0=0、P1=0、P2=0、P3=1。两个原 P1 已通过针对性回归；剩余问题不属于本轮修复范围。

## 2. 测试环境

- OS：Microsoft Windows 11 专业版 10.0.26200 64 位
- CPU：AMD Ryzen 5 5600 6-Core Processor              ，6 核/12 线程
- 内存：15.92 GB
- 磁盘：ZHITAI TiPlus7100s 1TB SSD NVMe
- Node/Electron：v20.20.2 / 30.5.1
- 模式：production renderer build through Electron；数据库：SQLite via better-sqlite3
- 开始：2026-07-30T12:39:03.575Z；Git：112a680b0f669d59e9dc9e7ae5748ad791e5f9d9；工作区未提交修改：是

## 3. 当前功能清单

- 已实现且通过：Worker扫描、根目录前置验证、taskId唯一防御、批量写库、进度节流、取消持久化、历史列表/详情、设置持久化与历史裁剪。
- P1回归：无效根目录统一持久化为failed且不进入Worker；重复taskId由数据库主键和事务拒绝，不覆盖旧任务。
- 部分实现：历史类型分布只返回前5类；进度监听缺少释放接口。
- 未实现或禁用：隐藏文件策略、可配置符号链接、系统通知、深色主题。

## 4. 测试用例统计

- 总用例：61；通过：53；失败：0；跳过：8
- 功能完整度：86.89%（跳过未计为通过）

## 5. 功能测试结果

| 用例编号 | 模块 | 场景 | 预期 | 实际 | 结果 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| SCAN-001 | 扫描入口 | 初始状态 | 无历史、按钮可用、无自动任务 | history=0, button=true | PASS | Renderer DOM + history:list |
| SEC-001 | 安全 | Renderer Node 隔离 | require/process/ipcRenderer 均不可用 | {"history":[],"scanButton":true,"nodeRequire":"undefined","nodeProcess":"undefined","ipcRenderer":"undefined"} | PASS | Runtime.evaluate |
| SETTINGS-002 | 设置 | 真实 IPC 保存 | 返回值与设置文件一致 | {"largeFileThresholdBytes":104857600,"historyLimit":20,"reduceMotion":true} | PASS | C:\Users\ADMINI~1\AppData\Local\Temp\localflow-acceptance-1785415143575\user-data\settings.json |
| SETTINGS-002A | 设置 | 设置文件类型 | 数字和布尔类型正确 | {"largeFileThresholdBytes":104857600,"historyLimit":20,"reduceMotion":true} | PASS | settings.json |
| ROOT-001 | 根目录 | 空字符串路径 | failed/INVALID_ROOT_PATH，不启动Worker | failed/INVALID_ROOT_PATH, files=0, workerEvents=0 | PASS | root-empty-1785415175972 |
| ROOT-002 | 根目录 | 不存在路径 | failed/ROOT_NOT_FOUND，不启动Worker | failed/ROOT_NOT_FOUND, files=0, workerEvents=0 | PASS | root-missing-1785415176049 |
| ROOT-003 | 根目录 | 文件路径而非目录 | failed/ROOT_NOT_DIRECTORY，不启动Worker | failed/ROOT_NOT_DIRECTORY, files=0, workerEvents=0 | PASS | root-file-1785415176109 |
| ROOT-004 | 根目录 | 无读取权限目录 | failed/ROOT_PERMISSION_DENIED，不启动Worker | failed/ROOT_PERMISSION_DENIED, files=0, workerEvents=0 | PASS | root-permission-1785415176168 |
| ROOT-005 | 根目录 | 启动前目录被删除 | failed/ROOT_NOT_FOUND且无文件快照 | failed/ROOT_NOT_FOUND, files=0, rejected=true | PASS | root-removed-1785415176230 |
| SCAN-EMPTY | 扫描成功 | empty 数据正确性 | 0 files/1 dirs/0 bytes | 0/1/0 | PASS | accept-empty-1785415176291 |
| IPC-EMPTY | 进度 | empty 进度节流与单调 | 单调；短任务<=6条，长任务<=20 events/s | 4 events, 32.01/s, monotonic=true | PASS | accept-empty-1785415176291 |
| SCAN-BASIC | 扫描成功 | basic 数据正确性 | 100 files/11 dirs/51200 bytes | 100/11/51200 | PASS | accept-basic-1785415177044 |
| IPC-BASIC | 进度 | basic 进度节流与单调 | 单调；短任务<=6条，长任务<=20 events/s | 5 events, 77.26/s, monotonic=true | PASS | accept-basic-1785415177044 |
| SCAN-DEEP | 扫描成功 | deep 数据正确性 | 1000 files/111 dirs/260500 bytes | 1000/111/260500 | PASS | accept-deep-1785415177769 |
| IPC-DEEP | 进度 | deep 进度节流与单调 | 单调；短任务<=6条，长任务<=20 events/s | 8 events, 15.33/s, monotonic=true | PASS | accept-deep-1785415177769 |
| SCAN-SPECIAL | 扫描成功 | special 数据正确性 | 11 files/15 dirs/326 bytes | 11/15/326 | PASS | accept-special-1785415178535 |
| IPC-SPECIAL | 进度 | special 进度节流与单调 | 单调；短任务<=6条，长任务<=20 events/s | 5 events, 287.18/s, monotonic=true | PASS | accept-special-1785415178535 |
| DATA-001 | 历史详情 | 类型数量之和 | 100 | 100 | PASS | accept-basic-1785415177044 |
| DATA-001-SIZE | 历史详情 | 类型大小之和与卡片行数 | 51200; <=5 categories | 51200; 5 categories | PASS | accept-basic-1785415177044 |
| DATA-002 | 分析 | 分析总数与大小 | 100/51200 | 100/51200 | PASS | accept-basic-1785415177044 |
| PATH-001 | 路径 | Unicode/空格/深层路径 | 所有 Oracle 路径存在 | 11/11 | PASS | file:file-list |
| PATH-ABNORMAL | 异常路径 | 扫描中删除和移动文件 | 应用不崩溃，任务结束并记录错误或最终真实文件 | completed, success=4998, errors=2 | PASS | accept-abnormal-1785415179258 |
| PATH-SYMLINK | 异常路径 | 损坏符号链接 | 跳过且不无限递归 | created=true, status=completed | PASS | accept-abnormal-1785415179258 |
| SETTINGS-003 | 设置 | 100MB 大文件边界 | 等于及大于阈值共 2 个且倒序 | 2: above.bin,equal.bin | PASS | accept-large-low-1785415181654 |
| SETTINGS-003A | 设置 | 阈值只影响新任务 | 旧任务2，新任务0 | old=2, new=0 | PASS | accept-large-low-1785415181654, accept-large-high-1785415182776 |
| SCAN-005 | 扫描失败 | 根目录不存在 | 失败终态且不展示成功 | failed, ROOT_NOT_FOUND | PASS | root-missing-1785415176049 |
| TASKID-001 | 任务ID | 正常唯一 taskId | 正常完成且数据准确 | completed, files=100 | PASS | accept-duplicate-id-1785415183888 |
| TASKID-002 | 任务ID | 顺序提交相同 taskId | 第二次DUPLICATE_TASK_ID且旧数据不变 | Error: page.evaluate: Error: Error invoking remote method 'file:file-scan': Error: DUPLICATE_TASK_ID: 扫描任务 ID 已存在, rows=100, bytes=51200, history=1 | PASS | accept-duplicate-id-1785415183888 |
| DB-002 | 数据库 | 同一 taskId 重复提交 | 拒绝且保持100条 | 100 rows | PASS | accept-duplicate-id-1785415183888 |
| TASKID-003 | 任务ID | 并发提交相同 taskId | 一个完成、一个DUPLICATE_TASK_ID | fulfilled=1, rejected=1, files=100, history=1 | PASS | accept-concurrent-duplicate-1785415185321 |
| TASKID-004 | 任务ID | 重新扫描相同目录 | 两个新taskId且数据隔离 | accept-rescan-first-1785415185386/accept-rescan-second-1785415185386, files=100/100 | PASS | accept-rescan-first-1785415185386, accept-rescan-second-1785415185386 |
| CANCEL-001 | 取消 | 真实停止 | cancelled 且 2秒内 | 8.99ms, cancelled/cancelled | PASS | accept-cancel-1785415186813 |
| CANCEL-003 | 取消 | 部分历史且不继续写库 | 单条、partial、计数稳定、无完整图表 | history=1, rows=2033->2033, categories=0 | PASS | accept-cancel-1785415186813 |
| TASKID-005 | 任务ID | 取消后重新扫描 | 新taskId完成且旧任务保持取消 | old=cancelled, new=completed, files=100 | PASS | accept-cancel-1785415186813, accept-after-cancel-1785415187399 |
| TASKID-006 | 任务ID | 失败后重试 | 新taskId完成且不覆盖失败记录 | old=failed/ROOT_NOT_FOUND, new=completed, files=1 | PASS | accept-retry-failed-1785415188108, accept-retry-success-1785415188175 |
| SCAN-004 | 并发 | 并发第二任务 | 不启动第二 Worker且形成明确失败 | Error: page.evaluate: Error: Error invoking remote method 'file:file-scan': Error: 已有扫描任务正在运行; detail=failed | PASS | accept-concurrent-second-1785415188407 |
| STRESS-001 | 稳定性 | 连续扫描5次 | 全部完成且Main峰值增长<=30% | completed,completed,completed,completed,completed; growth=-0.56% | PASS | dense-10000 runs 1-5 |
| PERF-dense-10000 | 性能 | dense-10000 3轮 | 全部完成且无>500ms Renderer长任务 | 4843.05ms, 3509.99ms, 4073.91ms | PASS | dense-10000 |
| PERF-metadata-30000 | 性能 | metadata-30000 3轮 | 全部完成且无>500ms Renderer长任务 | 16802.23ms, 12937.07ms, 10397.38ms | PASS | metadata-30000 |
| PERF-mixed-3gb | 性能 | mixed-3gb 3轮 | 全部完成且无>500ms Renderer长任务 | 6350.52ms, 6612.13ms, 6077.02ms | PASS | mixed-3gb |
| SETTINGS-004 | 设置 | 历史持久层裁剪 | 保存后数据库最多5条 | 20->5 | PASS | history:list |
| DB-003 | 历史 | 裁剪不删除真实文件 | 所有夹具仍存在 | [true,true,true] | PASS | temporary fixtures |
| HISTORY-UI | 历史 | 真实列表渲染 | 真实行、无横向溢出 | {"rows":5,"horizontal":false,"title":"任务历史"} | PASS | Activity DOM |
| DETAIL-404 | 历史详情 | 不存在任务 | 返回null且页面可处理 | null | PASS | history:detail |
| DETAIL-001 | 历史详情 | 按taskId刷新读取 | stress-dense-5-1785415275235 | stress-dense-5-1785415275235 | PASS | stress-dense-5-1785415275235 |
| SEC-002 | 安全 | 历史taskId校验 | 空ID被拒绝 | true | PASS | history:detail |
| SEC-003 | 安全 | 窗口隔离配置 | contextIsolation默认true、nodeIntegration默认false | BrowserWindow未显式关闭安全默认值 | PASS | electron/main.ts |
| SEC-004 | 安全 | Preload白名单 | 仅contextBridge暴露electronAPI | electronAPI | PASS | electron/preload.ts |
| SEC-005 | 安全 | 扫描IPC路径校验 | Main校验filePath/taskId | filePath/taskId直接传入ScanManager | PASS | electron/ipc/file.ts |
| SEC-006 | 稳定性 | 进度监听释放能力 | Preload返回可调用unsubscribe | 返回精确listener清理闭包 | PASS | electron/preload.ts |
| SETTINGS-005 | 历史 | 清空历史 | 历史归零且源文件存在 | 5->0, deleted=5 | PASS | history:clear |
| SETTINGS-002B | 设置 | 重启持久化 | {"largeFileThresholdBytes":1073741824,"historyLimit":10,"reduceMotion":false} | {"largeFileThresholdBytes":1073741824,"historyLimit":10,"reduceMotion":false} | PASS | settings.json |
| SCAN-002 | 扫描入口 | 原生目录选择对话框人工取消 | 人工验证 | 未验证 | SKIP | 自动化边界 |
| CANCEL-DIALOG | 取消 | 停止/继续确认弹窗人工交互 | 人工验证 | 未验证 | SKIP | 自动化边界 |
| UI-WINDOW | 界面 | 扫描期间窗口拖动与缩放 | 人工验证 | 未验证 | SKIP | 自动化边界 |
| PATH-PERMISSION | 异常 | 真实无权限目录（禁止修改系统ACL） | 人工验证 | 未验证 | SKIP | 自动化边界 |
| PATH-LOCK | 异常 | 其他进程独占锁文件 | 人工验证 | 未验证 | SKIP | 自动化边界 |
| SHELL-VISUAL | 资源管理器 | 资源管理器窗口肉眼定位 | 人工验证 | 未验证 | SKIP | 自动化边界 |
| SEC-ANTIVIRUS | 环境 | 安全软件影响 | 人工验证 | 未验证 | SKIP | 自动化边界 |
| CRASH-001 | 恢复 | 强杀进程后的崩溃恢复 | 人工验证 | 未验证 | SKIP | 自动化边界 |
| DB-INTEGRITY | 数据库 | SQLite完整性 | ok | ok | PASS | C:\Users\ADMINI~1\AppData\Local\Temp\localflow-acceptance-1785415143575\user-data\app.db |

## 6. 数据正确性结果

- 总大小口径：逻辑文件大小（stat.size），页面、任务历史与数据库一致。
- 基础/深层/Unicode夹具的文件数、目录数、总逻辑大小由独立Node遍历Oracle计算。
- 大文件边界使用稀疏文件，仅验证逻辑大小和阈值，不代表真实磁盘读取性能。
- 已发现：历史详情分类LIMIT 5会使分类数量合计小于任务文件总数。

## 7. 性能测试结果

| 数据集 | 文件数 | 目录数 | 大小 | 总耗时中位数 | files/s | DB耗时 | IPC数量 | 峰值内存 | 取消延迟 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense-10000 | 10000 | 501 | 9.77 MB | 4073.91 ms | 2454.65 | 133.84 ms / avg 3.73 / max 30.68 | 34 | 410.65 MB | — |
| metadata-30000 | 30000 | 601 | 29.3 MB | 12937.07 ms | 2318.92 | 456.68 ms / avg 3.94 / max 37.05 | 98 | 414.69 MB | — |
| mixed-3gb | 3003 | 101 | 3083.72 MB | 6350.52 ms | 472.88 | 61.95 ms / avg 4.23 / max 33.37 | 52 | 402.15 MB | 8.99 ms |

每组运行3次，第一轮为冷启动参考，报告中位数；完整逐轮数据见 metrics JSON。

## 8. 性能瓶颈分析

- Worker返回的分阶段指标显示 Hash、stat、readdir、数据库写入和IPC实际耗时；占比以 metrics JSON 的 performance 字段为证据。
- 扫描会对每个成功文件计算SHA-256，3GB夹具通常由Hash/内容读取主导；数据库使用500条事务与4批背压，并非逐条提交。
- Main与Worker同进程，操作系统无法分别采集Worker线程内存；进程树总峰值可信，Main/Worker拆分值标为未采集。
- Renderer使用长任务观察器和50ms心跳测量响应，未用估算值替代未采集指标。

## 9. 稳定性结果

- 连续5次10000文件扫描结果见 STRESS-001；SQLite完整性结果：ok。
- Renderer错误数：0；进度单调性和事件频率逐任务记录。

## 10. 安全检查结果

- contextIsolation/nodeIntegration保持Electron安全默认值；Renderer运行时不能访问require/process/ipcRenderer。
- 历史详情taskId和资源管理器文件归属有校验；扫描入口在Main启动Worker前验证绝对目录、存在性、目录类型和可读性。
- 设置文件仅由Main Service读写；历史清理只删除SQLite记录。

## 11. 设置生效检查

- 设置通过真实IPC写入临时userData/settings.json，重启后保持。
- 100MB边界为 >=：等于和大于阈值均进入排行；旧任务使用任务快照，新阈值只影响新任务。
- historyLimit更新后真实裁剪SQLite；清空历史未删除测试源文件。

## 12. 问题清单

| 编号 | 等级 | 模块 | 问题 | 复现步骤 | 证据 | 建议 |
| --- | --- | --- | --- | --- | --- | --- |
| ISSUE-008 | P3 | 设置 | 分析文案固定显示100MB，与500MB/1GB任务阈值不一致。 | 设置500MB后扫描包含大文件的目录。 | electron/services/aiService.ts | 使用任务快照阈值格式化文案。 |

## 13. 未执行测试

原生选择对话框人工取消、确认弹窗、窗口拖动、安全软件影响、真实ACL无权限、独占锁、资源管理器肉眼定位和强杀恢复未自动执行，均在用例表标为SKIP。

## 14. 发布建议

**两个 P1 已解除；完成报告中列出的桌面人工验收后可发布。** SHA-256仍用于增量文件状态和内容一致性判断，本轮未修改其策略。
