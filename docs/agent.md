# Renderer 设计与开发记录

## 2026-07-15 · AI 智能文件管理助手首版

### 本次修改

- 重建 Vue Renderer 入口，接入 Vue Router 与 Pinia，修复原入口重复 `createApp` 的问题。
- 建立完整桌面应用壳层：macOS 交通灯、可拖拽标题区、半透明侧栏、空间用量、用户入口、全局命令面板。
- 新增 7 个完整页面：概览、所有文件、智能整理、重复文件、AI 助手、最近活动、设置。
- 新增统一图标组件与基础设计系统，覆盖按钮、面板、文件卡片、列表、切换开关、浮层、Toast、页面转场等状态。
- 添加 Pinia 应用状态，演示扫描进度、通知与 Command Palette 开关。

### 设计思路

界面定位不是后台管理系统，而是专注、安静的 macOS 桌面工具。整体使用暖灰背景与半透明白色面板，强调色为低饱和鸢尾紫；大面积留白配合克制阴影建立层级。概览页用一张高质感 AI 洞察卡作为视觉焦点，其余数据通过轻量卡片和文件行呈现。AI 助手采用专注对话布局，文件操作页始终强调“确认后执行、可撤销”，增强用户信任。

## 2026-07-15 · 布局规格统一

- Electron 默认窗口调整为 1440 × 900，居中打开，最小尺寸为 1024 × 680。
- Sidebar 固定为 240px，不再在窄窗口下缩小；Main 保持自适应并增加 `min-width: 0` 防止内容溢出。
- 所有标准页面使用独立 64px Header，内容区域统一为左右与底部 32px padding。
- 主视觉卡片使用 24px 圆角，内容卡片统一为 16px，重要浮层与汇总区域使用 20px，形成 16–24px 的区域圆角规范。

## 2026-07-15 · Sidebar 导航重构

- 品牌调整为 `LocalFlow`，副标题为 `AI File Assistant`。
- 主导航精简为：首页、文件管理、智能扫描、AI 助手、设置，并配置对应线性图标。
- 当前菜单使用半透明亮色面板、紫色文字和侧边指示条高亮；hover 提供轻微位移与颜色过渡。
- 底部用户区展示头像、用户名和 `LocalFlow v1.0.0` 版本号。
- 新增 240px / 76px 展开收缩模式，收缩状态使用 localStorage 持久化；收缩后保留图标 tooltip 和用户头像。

## 2026-07-15 · Home 控制中心重构

- 首页路由改用 `Home.vue`，顶部使用 `Good Afternoon 👋 / 让你的文件管理更智能` 欢迎区域。
- 新增三张快捷操作卡：开始扫描、AI 整理、磁盘分析；具备悬浮抬升、图标缩放、箭头位移和扫描进度微动画。
- 重构 `SystemCard.vue` 为高级系统信息卡，通过 preload IPC 读取操作系统、Electron 版本与应用数据目录，不再展示 JSON。
- 新增 `AIWidget.vue`，以 ChatGPT Desktop 风格作为首页视觉核心，展示机器人身份、能力列表和“开始对话”入口。
- 首页样式独立放在 `home.css`，方便后续迭代而不污染全局设计系统。

## 2026-07-15 · 全局设计系统与字号升级

- 新增 `src/styles/design-system.scss`，集中定义主题色、语义色、文字、间距、圆角、阴影和动效 Token，并在所有页面样式之后加载。
- 整体字号上调：正文 14px、次要正文 13px、辅助信息 12px、区域标题 18px、页面标题 24px、大标题 32px；关键界面文字不再使用 7–10px。
- 统一主题为低饱和鸢尾紫 `--color-primary-*` 色阶，并提供 success / warning / danger / info 语义色。
- 提供 `.text-*`、`.surface-*`、`.interactive-card`、`.btn-primary` 公共类，并统一现有 Sidebar、Home、文件、整理、重复文件、AI、活动和设置页面的文字比例。
- 新增 `docs/design-system.md` 作为以后修改和新增页面的强制规范；新样式必须优先引用 Token，不再散落硬编码视觉值。

### 后续修改约定

下一次修改前先阅读本文件。当前页面数据主要为高保真演示数据；接入真实功能时优先保留现有组件结构与视觉语义，将 `views` 中的静态数组替换为 Pinia store + Electron preload IPC 数据。建议下一步补充真实文件选择、扫描进度事件、文件缩略图协议与主题切换。

## 2026-07-15 · 今日调整汇总与后续页面方案

### 今日已经完成

- 将初始 Renderer 重构为可展示的 LocalFlow 桌面应用，完成 Vue Router、Pinia、全局命令面板和七个页面的基础结构。
- Electron 默认窗口设置为 1440 × 900；Sidebar 为 240px，收缩后为 76px；Header 为 64px；页面内容 padding 为 32px。
- Sidebar 更新为 `LocalFlow / AI File Assistant` 品牌，包含首页、文件管理、智能扫描、AI 助手、设置，并支持当前菜单高亮、hover 动画与收缩状态持久化。
- 首页更新为控制中心，包含欢迎区域、开始扫描、AI 整理、磁盘分析、系统环境卡片和 LocalFlow AI 核心模块。
- `SystemCard.vue` 已通过 `window.electronAPI` 获取系统信息；Renderer 中未直接使用 `ipcRenderer`。
- 建立全局 SCSS 设计系统，将正文提升到 14px、辅助文字提升到 12–13px，并统一主题色、间距、圆角、阴影和动效。
- 新增 `docs/design-system.md`，后续新增或修改页面必须优先使用其中的 Token 和公共样式。
- 当前代码已通过 TypeScript 严格检查以及 Renderer、Electron Main、Preload 构建。

### 已确认但尚未生成代码的下一阶段方案

- `/files` 将重构为文件管理中心：顶部扫描状态、文件数量/占用空间/重复文件统计、筛选工具栏和虚拟文件列表。文件列表必须使用虚拟滚动，只渲染可视区域与少量缓冲行。
- AI 主路由统一为 `/ai`；旧 `/assistant` 应保留重定向，避免已有入口失效。
- `/ai` 使用左右结构：左侧历史任务，右侧 ChatGPT Desktop 风格聊天窗口；消息类型区分用户消息、AI 消息、工具执行状态和执行结果。
- `/settings` 使用 macOS 设置风格，内部包含基础设置、扫描设置、AI 设置、主题设置四个分类。
- 下一阶段按用户指定顺序推进：组件树 → UI 视觉规范 → 分批生成代码 → 架构检查，不一次生成全部代码。
- 计划拆分组件目录：`components/layout`、`components/home`、`components/file`、`components/ai`；业务状态和 Electron 调用放在 Store/Service，UI 组件保持单一职责。

### 强制开发约束

- 使用 Vue 3 Composition API、`<script setup lang="ts">` 和 TypeScript 严格模式。
- Electron 能力只能通过 `window.electronAPI` 暴露，禁止 Renderer 直接导入或调用 `ipcRenderer`。
- 新样式使用 SCSS，并遵守 `docs/design-system.md`；关键文字不得回退到 7–10px。
- 所有核心页面需要覆盖初始、加载、正常、空、错误和权限不足状态，并支持浅色/深色主题与减少动态效果。

## 2026-07-17 · Electron ESM 与 better-sqlite3 启动修复

- 修复 Electron Main 启动时报错 `ReferenceError: __filename is not defined`：根因是 Vite 将 `better-sqlite3` 的 CommonJS `bindings` 代码打入 ESM 主进程产物。
- 在 `vite.config.ts` 中将 `better-sqlite3` 标记为 Main 进程 external，并用 `fileURLToPath(import.meta.url)` 替代配置文件中的 CommonJS `__dirname`。
- 将窗口加载改为可等待的异步流程，为应用 bootstrap 和 macOS 窗口重建补充明确的错误捕获，避免 `UnhandledPromiseRejectionWarning`。
- 为 electron-builder 增加 `**/*.node` 的 `asarUnpack`，确保原生二进制在打包后可加载。
- 加入 `@electron/rebuild`、`rebuild:native` 和 `postinstall: electron-builder install-app-deps`，确保 `better-sqlite3` 使用 Electron 的 ABI，而不是系统 Node ABI。
- `initDatabase()` 改为幂等单例，避免 `fileRepository` 模块加载与 Main bootstrap 重复打开数据库。
- 已针对 Electron 30.5.1 / ABI 123 安装 `better-sqlite3` 预编译二进制；实际启动 8 秒无 stderr，数据库创建成功。
- 当前严格类型检查仍被近期扫描模块中的既有问题阻塞：未使用变量、`fileService` 缺少返回值及 Home 的 `scannedCount` 类型缺失；本次未越权修改这些业务代码。

## 2026-07-18 · 扫描通知与数据库分页修复

- 为已有 `files` 表增加启动迁移：检测并补充 `scanTime` 字段，回填旧数据，并建立 `(taskId, scanTime)` 分页索引；不能只依赖 `CREATE TABLE IF NOT EXISTS` 更新旧表。
- 扫描任务现在会发送开始状态、每 500 条进度、完成状态和取消状态，修复完成后无最终通知及取消时发送旧状态覆盖新状态的问题。
- Home 根据 `taskId` 同步更新对应目录的扫描计数与运行状态；分页按钮显式使用当前目录任务，不再依赖最后一次通知留下的任务参数。
- 修复 `fileService` 缺少返回值、目录路径类型未收窄及 preload 无效导入，严格 TypeScript 检查与 Renderer/Main/Preload 构建均已通过。
- 本机数据库已确认包含 `scanTime`，真实分页 SQL 执行正常，当前数据为 0 条且数据库完整性检查结果为 `ok`。

## 2026-07-18 · 首页扫描功能模块化

- 删除 Home 中临时的文件夹列表、`u-button/n-button`、手工分页、调试输出和直接 IPC 业务逻辑，同时删除未被路由或组件引用的测试页 `src/views/SystemCard.vue`。
- 启用原本为空的 `QuickAction.vue`，统一首页三张快捷操作卡片的图标、文案、状态、悬浮效果和点击事件。
- 新增 `src/stores/scan.ts`，集中管理目录选择、任务创建、500 条进度通知、完成状态、取消状态和异常信息；Home 只负责页面编排和用户反馈。
- 首页“开始扫描”已接入真实 Electron 扫描：运行中显示目录与已扫描数量，再次点击可取消；完成或取消后展示真实结果并支持重新扫描。
- “AI 整理”“磁盘分析”和“开始对话”分别连接现有 `/organize`、`/files`、`/assistant` 路由；欢迎语根据本机时间动态显示。
- 为运行态增加克制的扫描脉冲与底部流动进度动画，继续使用全局主题 Token；严格类型检查与 Renderer/Main/Preload 构建已通过。

## 2026-07-19 · 扫描统计与完成后 AI 洞察

- 首页扫描快捷卡现在同时显示扫描总数、成功数与失败数；运行中可取消，完成后保留最终统计。
- 重构文件遍历错误边界：无法访问的目录或单个文件只增加失败计数并继续扫描，避免一个 I/O 异常提前终止同级后续文件。
- 启用独立 `aiService.ts`，扫描完成后通过专用 IPC 从 SQLite 聚合文件类型、总容量、大文件、长期未修改文件和疑似重复文件。
- 新增 `ScanInsight.vue`，覆盖分析中、分析成功与分析失败状态，向用户反馈空间指标、关键洞察和可执行整理建议。
- 新增 `ScanAnalysisResult`、分类统计和洞察共享类型；分析逻辑位于 Electron Service，Renderer 只通过 `window.electronAPI.analyzeScan()` 调用。
- 当前未配置外部模型密钥，因此采用本地隐私型智能分析；接口与 UI 已解耦，后续替换为云端模型时无需修改首页。
- 使用真实的 95,810 文件任务验证聚合查询：扩展名 306 类、大文件 23 个、长期未修改文件 37,366 个，完整分析 SQL 耗时约 286 ms。
- 严格 TypeScript 检查及 Renderer/Main/Preload 构建均已通过。

## 2026-07-19 · 扫描快照、取消清理与 Hash 增量校验

- 新增 `scan_tasks` 持久化任务表，记录扫描根目录、running/completed/canceled 状态、完成时间和清理时间。
- 成功任务标记为 `completed` 并永久保留对应 SQLite 文件快照；历史文件数据自动回填为成功任务，不破坏既有扫描结果。
- 取消任务默认保留 10 分钟，之后使用事务同时删除该任务的文件数据和任务记录；程序意外退出时，遗留 running 任务会在下次启动转为 canceled 并继续延迟清理。
- `files` 表新增 SHA-256 `hash` 和 `changeState`，变化状态包括 `new`、`baseline`、`unchanged`、`modified`。
- 下次扫描同一路径时，只读取最近一次 completed 快照：先比较路径、文件类型、修改时间和大小；元数据相同再计算并比较 SHA-256，元数据不同则标记 modified 并保存新的 Hash 基线。
- 旧快照没有 Hash 时，首次复扫会生成 `baseline`；从下一次复扫开始即可进行完整 Hash 二次校验。
- Hash 使用流式读取，避免把大文件一次性加载进内存；用户取消时，已经进入的文件 I/O 会完成并暂存，随后由取消任务清理机制统一删除。
- 真实数据库迁移后保留 262,240 条既有数据，3 个历史任务回填为 completed；数据库完整性为 `ok`。
- 已通过回滚式验证确认元数据匹配、Hash 匹配和取消任务事务删除均正常，测试记录未写入数据库。
- 严格 TypeScript 检查及 Renderer/Main/Preload 构建均已通过。

## 2026-07-28 · 取消扫描历史持久化

- 修复取消任务只标记 `canceled` 后延迟删除、没有形成可查询历史记录的问题；取消任务现在以 `cancelled + isPartial` 持久保存在 `scan_tasks`。
- `scan_tasks` 增加文件数、文件夹数、已读取字节、耗时和部分结果标记，并为旧数据库提供幂等迁移；旧 `canceled` 状态会转换为 `cancelled`。
- 取消 IPC 会等待当前文件 I/O 安全结束，写入最后不足 500 条的缓冲数据，再保存历史并返回 Renderer；同一 `taskId` 依靠主键更新和共享等待队列防止重复记录。
- 新增统一 History Pinia Store 与 `history:list` 查询链路，首页最近扫描和任务历史页共用同一份真实数据，取消后无需重启即可刷新。
- Renderer 不再本地 `upsert` 取消历史，只在 Main 返回落库结果后重新查询；数据库终态更新限定为 `running` 任务，确保同一 `taskId` 只完成一次状态落库。
- 已取消记录统一显示“已取消”和“（部分）”，不会被表现为完整扫描结果；从历史页重新扫描会生成新的 `taskId` 并保留原记录。
- 使用独立 Electron 用户数据目录验证立即取消、部分扫描后取消、重复取消和重启持久化；类型检查、Renderer/Main/Preload 构建及 Windows 安装包构建通过。

## 2026-07-28 · 设置页真实业务接入

- 新增共享 `AppSettings` 模型与 Main 侧 `SettingsService`，设置持久化到 Electron `userData/settings.json`；写入使用临时文件替换、串行队列和运行时校验，损坏或缺失配置会按字段回退默认值。
- 新增设置读取、更新、恢复默认值及清空历史的 Preload 白名单与 IPC；Renderer 只通过 `window.electronAPI` 交互，不直接访问 Node.js 文件系统。
- 设置页保留原有结构和手动保存交互，真实接入“大文件判断标准”“历史记录保留数量”“减少动态效果”、恢复默认值、清空扫描历史及应用版本信息。
- 大文件阈值在创建扫描任务时固化到 `scan_tasks`，聚合分析按任务快照读取阈值；旧任务继续使用兼容的 100 MB 默认值。
- 历史保留数量会在设置保存、恢复默认值和新任务结束后执行裁剪；清空历史只删除扫描历史及其数据库快照，不触碰电脑中的真实文件。
- “减少动态效果”会立即应用到根节点并持久化，公共样式同时保留 `prefers-reduced-motion` 支持。
- 当前没有真实底层能力的最大排行数量、符号链接、隐藏文件、扫描通知和深色主题控件保持原位置但禁用，避免伪造保存成功。
- 使用隔离用户数据目录验证默认值、保存、重启恢复、损坏配置回退、未知字段兼容、并发写入、历史裁剪/清空/重置，以及 100 MB 与 500 MB 阈值对真实扫描结果的影响。
- TypeScript 严格检查、Renderer/Main/Preload 构建和设置页控制台检查均通过；文件系统写入失败的界面错误路径已实现，但尚未通过故障注入验证。

## 2026-07-29 · 首页扫描结果模块顺序

- 调整扫描成功后的首页内容顺序，将完整的 `ScanInsight` 扫描分析模块移动到“最近扫描”模块上方。
- 保留原有分析状态、真实数据来源、最近扫描组件和扫描业务逻辑，仅调整已有组件的页面编排。

## 2026-07-29 · 文件扫描性能优化

- 将文件扫描迁移到持久化 `worker_threads` Worker，Main 继续负责任务创建、取消、历史终态持久化和节流进度转发；Worker 入口同时由 Vite 构建为 `dist-electron/scanWorker.js`，已验证开发环境及 `app.asar` 打包环境。
- 扫描改用显式目录队列和 `readdir({ withFileTypes: true })`，目录并发为 8、`stat` 并发为 16；不创建无限 `Promise.all`，默认跳过符号链接，并保留目录与文件访问异常计数。
- 扫描发现与 SQLite 写入通过有限批次队列解耦，保持每批 500 条、最多积压 4 批；插入语句与事务每个任务只创建一次，每批只提交一次。
- SQLite 启用 WAL、`synchronous=NORMAL` 和 `busy_timeout=5000`；扫描文件数据由 Worker 内的唯一批量写入链路处理，Main 仅在扫描开始和结束时写任务状态。
- SHA-256 与增量状态判断移动到元数据发现和初次批量入库完成后的第二阶段，Hash 并发为 4；成功任务完成时仍保证所有文件 Hash 与 `new/baseline/unchanged/modified` 结果完整。
- Worker 进度按 150ms 节流，仅传递累计统计和最近 20 个文件；完整文件列表仍通过 SQLite 分页读取，首条与终态通知不受节流影响。
- 增加低开销扫描指标：总耗时、累计 readdir/stat/Hash/数据库读写/IPC 耗时、文件与目录数、文件吞吐、每批事务耗时及最大积压批数；任务结束时输出 `[scan-performance]` 结构化日志。
- 相同 `node_modules/naive-ui` 样本（5,040 文件、36,216,606 字节）从 43.28 秒降至 1.74 秒，约提升 24.8 倍；优化后 Worker 吞吐约 3,078 文件/秒，数据库写入累计 55.63ms。
- 验证首次扫描 5,040 行均有 Hash，复扫 5,040 行均为 `unchanged`；取消等待约 4ms，并正确持久化 `cancelled + isPartial` 历史。
- TypeScript、Renderer/Main/Preload/Worker 构建、Windows NSIS 打包及打包后 Worker 实机扫描通过；项目当前未配置 lint 脚本。

## 2026-07-29 · 扫描完成状态同步修复

- Worker 完成并成功写入终态历史后，Main 现在先向 Renderer 发送 `completed/canceled`，再执行可能较慢的旧历史快照裁剪，避免大量删除期间页面仍显示“扫描中”。
- Main 忽略任务进入终态后迟到的 Worker 进度；Scan Store 同样禁止 `running` 事件覆盖同一任务的 `completed/canceled` 状态。
- `createAtask` 返回结果只更新当前同一 `taskId`，避免旧任务结束响应覆盖后来启动的任务状态。

## 2026-07-29 · 历史任务详情与失败状态持久化

- 新增 `/activity/:taskId` 历史详情路由，任务历史列表“查看”会仅携带真实 `taskId` 跳转；刷新详情页后仍通过 Preload/IPC 从 SQLite 重新查询。
- 新增统一的 `HistoryDetail.vue`，共用一套任务概要，根据真实状态渲染成功、已取消、失败三种内容；公共侧边栏继续由 `App.vue + Sidebar.vue` 提供。
- 成功详情从该任务已经持久化的 `files` 快照实时聚合文件类型分布、主要目录占用，并按任务扫描时固化的大文件阈值分页查询大文件排行，不增加静态假数据。
- 取消和失败详情只展示已落库的部分文件数、目录数、大小及耗时，不生成文件类型分布、目录占用或大文件排行等虚假完整结果。
- `scan_tasks` 增加 `errorCount/errorMessage/errorCode/failedPath/failedAt` 的幂等迁移；Worker/Main 异常现在保存为独立 `failed` 终态，不再错误归类为 `cancelled`。
- 失败持久化仍限定 `WHERE status = 'running'`，同一任务终态只写入一次；Worker 会向 Main 传递可获得的错误码与失败路径，Renderer 只显示经过整理的用户可读错误。
- 新增历史详情、分页大文件、在资源管理器中显示文件和打开扫描目录的 Preload 白名单；Renderer 未直接使用 Node、SQLite 或 `ipcRenderer`。
- 在隔离 `userData` 中用真实文件扫描验证成功、部分扫描后取消、并发任务失败、5+1 大文件分页、列表跳转、详情刷新、返回和不存在状态。
- 1440 × 900 下完成两轮三状态截图校正；三页无横向滚动、最终主内容区无额外滚动条，控制台和页面运行时无新增错误。
- 严格 TypeScript 与 Renderer/Main/Preload/Worker 构建通过；常规安装包构建因正在运行的开发窗口锁定 `better_sqlite3.node` 无法重复重建，复用当前 Electron ABI 原生模块的 `npmRebuild=false` NSIS 打包验证通过。

## 2026-07-29 · 设置编辑、持久化与扫描任务配置修复

- 设置页可编辑字段改为直接绑定 `largeFileThresholdBytes/historyLimit/reduceMotion` 的真实业务类型，移除字符串解析与回填转换；交互控件显式使用 `no-drag`，页面视觉和布局未变。
- Settings Store 的并发初始化现在共享同一个 Promise；保存和重置不再在已有请求执行时静默返回旧值，避免旧设置被误判为保存成功并覆盖表单。
- 补回公共真实通知渲染并统一清理计时器；设置写入失败时保留用户草稿、显示失败反馈，不再出现无反馈的假成功。
- 新扫描会在 Main 中读取一次最新设置并生成不可变任务配置；大文件阈值继续固化到 `scan_tasks`，同时通过 Worker 协议传递给扫描 Worker，当前任务不受扫描中途设置变化影响。
- Settings Service 仍以 `app.getPath('userData')/settings.json` 作为唯一配置文件，使用字段校验、默认值补全、串行安全写入；开发日志只记录链路与字段名，不记录文件内容。
- 最大文件展示数量、符号链接配置、隐藏文件配置、扫描通知和主题尚无完整业务链路，继续保持禁用，不伪造已生效状态。
- 隔离环境验证控件修改、保存、刷新、重启、缺失/缺字段/非法/损坏配置回退、写入失败反馈、连续更新顺序、任务配置隔离和历史裁剪。
- 110 MB 测试文件在 100 MB 阈值下计入大文件、500 MB 阈值下不计入；历史限制为 5 时只保留最新 5 条数据库记录，扫描源文件保持存在。
- TypeScript 严格检查、Renderer/Main/Preload/Worker 构建及 Windows NSIS 安装包构建均通过。

## 2026-07-29 · 任务历史列表视觉校正

- 以 `design/references/scan-home-history-1440x900.png` 为视觉基准，对任务历史列表进行样式差异校正；未修改历史数据、路由、IPC、Store 或交互逻辑。
- 修复历史面板的 Flex 收缩问题：工具栏固定为 74px、表头为 42px、记录行为 55.25px，8 条记录与底部说明可在 608px 面板内完整排布。
- 搜索框调整为 270px、排序选择调整为 192px，统计图标调整为 48px；同步校正标题区、统计卡和列表面板的垂直间距。
- 历史页面固定在主内容可用高度内并隐藏页面级溢出，1440 × 900 下不再出现右侧整体滚动条或横向滚动。
- 长统计文字改为单行省略，避免取消或失败任务的“部分”标记撑高表格行。
- 设计图文件实际为 1586 × 992 的缩放导出；侧边栏仍遵循公共布局规定的 216px，没有为历史页单独覆盖公共侧边栏。

## 2026-07-29 · 扫描项目完整验收

- 仅新增验收夹具生成器、独立 Oracle、Electron 自动验收脚本与报告，未修改生产业务逻辑；所有扫描源、数据库和 `userData` 均位于系统临时隔离目录并在测试后清理。
- 实际执行 49 个用例，37 通过、4 失败、8 项因原生桌面交互或安全边界标记为未验证，功能完整度 75.51%，整体结论为不通过。
- 真实发现两个 P1：不存在的根目录被错误记录为 `completed`；重复使用同一 `taskId` 会将旧文件快照累加为重复数据。
- 另记录两个 P2：历史详情类型分布只取前 5 类；Preload 的扫描进度订阅没有提供可调用的释放闭包；一个 P3 为分析文案固定显示 100MB。
- 独立 Oracle 验证文件数、目录数、逻辑大小、Unicode 路径和大文件阈值；SQLite `integrity_check` 为 `ok`，取消任务真实落库且 7.07ms 内停止，历史裁剪和清空不会删除源文件。
- 三轮性能中位数：10,000 文件 3.99s，30,000 文件 11.08s，约 3GB 稀疏混合目录 6.18s；最大进程树峰值内存 474.69MB，Renderer 未观察到超过 100ms 的长任务。
- 分阶段数据确认 SHA-256 文件内容读取为最大瓶颈、stat 次之，500 条事务批量写库和节流 IPC 不是当前主导项。
- 设置通过真实 IPC 写入隔离 `userData/settings.json`，重启保持；100MB 大文件边界、任务配置隔离、历史保留数量均实际生效。
- TypeScript 严格检查和 Renderer/Main/Preload/Worker 生产构建通过；项目未配置 lint，原生对话框、窗口交互、真实 ACL、强杀恢复等 8 项明确保留为人工验收。

## 2026-07-29 · 扫描 P1 修复与回归

- 新增 Main 侧根目录验证：拒绝空值、相对路径、不存在路径、文件路径和不可读目录；验证失败会在 `scan_tasks` 保存真实 `failed` 记录和明确错误码，不启动 Worker。
- Worker 的首次根目录 `readdir` 仍保留二次防御，覆盖“Main 验证后、Worker 读取前目录被删除”的竞态；子目录和单文件异常继续沿用原有容错。
- `completed` 仅在 Worker 正常返回、任务未取消、最终写库完成且 `scan_tasks` 仍为 `running` 时写入；终态更新未命中唯一运行任务会直接失败。
- `scan_tasks.taskId` 继续使用主键，创建改为事务内纯 INSERT；删除原有 `ON CONFLICT DO UPDATE`，顺序或并发重复 ID 均返回 `DUPLICATE_TASK_ID`，不覆盖旧任务、不启动第二个 Worker。
- Renderer 的新任务 ID 改为 `crypto.randomUUID()`，相同目录重扫、取消后重扫和失败后重试均生成独立任务；Main 和 SQLite 仍作为最终防线。
- 11 个 P1 针对性用例全部通过；空目录、1,000/10,000 文件、取消、失败、历史列表/详情、设置阈值、历史数量限制基础回归通过，SQLite 完整性为 `ok`。
- 对当前真实库进行只读诊断：重复 taskId 行、同任务同路径重复快照和多余文件行均为 0，未清理或修改用户历史。
- SHA-256 仍用于完整内容读取后的增量 `hash/changeState` 判断；本轮未改变哈希策略。TypeScript 严格检查和 Renderer/Main/Preload/Worker 生产构建通过。

## 2026-07-29 · ISSUE-007 扫描监听生命周期修复

- Preload 的 `onScanProgress` 改为为每次订阅创建稳定的 `IpcRendererEvent` listener，并返回幂等的 `removeListener(FILE_SCAN, listener)` 闭包；未使用 `removeAllListeners`，不会影响其他订阅者。
- 新增共享 `Unsubscribe` 类型，Preload、Renderer 全局 `electronAPI` 声明和运行时返回值保持一致，不再使用 `any` 或 EventEmitter 返回类型。
- 扫描监听采用应用级生命周期：Renderer 启动时由 `main.ts` 初始化 Store，原因是扫描在离开首页后仍需继续更新；首页不再重复注册。
- Store 用模块普通变量保存 unsubscribe，重复注册会先释放旧 listener，并提供幂等 `disposeScanProgressListener()`；函数未进入响应式状态或持久化。
- 应用 `beforeunload` 与 Vite `import.meta.hot.dispose` 统一释放监听，路由页面不再各自维护同一监听。
- 新增独立 Electron 运行时回归脚本，验证返回类型、单次回调、取消、重复取消、重复注册、重新注册、多个独立监听、路由/HMR 生命周期和相同引用移除。
- 14/14 项通过；真实扫描成功、取消、失败和 SQLite 完整性均通过，TypeScript 严格检查及 Renderer/Main/Preload/Worker 生产构建通过。

## 2026-07-30 · SCAN-LARGE-C-001 系统盘扫描卡死验收

- 仅新增 `scripts/acceptance/run-large-c-scan.mjs` 和 `docs/acceptance/large-c/` 验收证据，未修改生产业务逻辑；使用独立 `userData` 扫描真实 `C:\`，测试结束后清理隔离数据库。
- 实测 3.72 秒内读取 91,722 个文件、20,902 个目录、27.21 GB，达到 20 GB 阈值后取消；取消响应 14ms，取消后 10 秒数据库行数保持 91,722，历史仅一条且状态为 `cancelled`。
- SQLite `integrity_check` 为 `ok`，最大批次积压为 1，数据库累计写入 855.52ms，进程树峰值内存 455.05MB，Renderer 探测往返最大 15.10ms，未观察到元数据扫描停滞。
- 用例最终判定 FAIL：Worker/Main 未提供独立心跳、Hash 已读字节、目录/Stat 活跃数、数据库待写批次和写入状态，无法可靠自动区分 Hash 卡住、Worker 退出、数据库背压或目录队列死锁。
- SHA-256 当前在元数据完成后完整读取所有文件，缺少单文件超时与读取字节进度；本轮在元数据阶段达到取消阈值，因此 Hash 阶段卡死仍未验证。
- 验收脚本语法、证据 JSON、Vue/TypeScript 严格检查及 Renderer/Main/Preload/Worker 生产构建通过；只有既有 Sass legacy API 弃用警告。

## 2026-07-30 · Worker 心跳、Hash 可观测性与可中止读取

- Worker 进度新增 `phase/heartbeatAt/currentFile/currentFileSize/hashedFiles/hashBytesRead`，阶段明确区分 metadata、hash 和 finalizing；1 秒独立心跳可判断 Worker 事件循环是否存活。
- `calculateFileHash()` 接入 AbortSignal 和累计读取回调；正常结束、流错误、提前关闭及取消都经过 `finally` 幂等销毁流，避免文件描述符或 Promise 悬挂。
- Worker 为每个任务创建 AbortController；取消或 shutdown 会立即中止最多 4 个并发 Hash 流，AbortError 不计为文件失败，也不会删除已落库的部分扫描记录。
- 新增 `SCAN-HASH-STALL-001`：16GB 稀疏文件真实进入 Hash，心跳、当前文件和 Hash 字节持续更新，167,116,800 bytes 时取消，15ms 内进入 cancelled，SQLite 完整性为 ok。
- 真实 C 盘复现读取 391,079 文件、87,454 目录、84.95GB；Hash 连续观测 96.43 秒读取 10.70GB、完成 21,869 个文件，平均 113.65MB/s，最大心跳间隔 2.264 秒，无停滞。
- 结论：此前“几十 GB 后不动”是元数据计数停止后仍在执行全量 SHA-256，并非 Worker 阻塞或特殊文件挂起；120 秒上限取消响应 187ms，取消后数据库不再增长。
- SHA-256 已是流式增量计算，改分块方式不能减少 I/O；建议后续把完整 Hash 迁移为可取消的后台分析阶段，或仅对增量确认/重复检测按需执行，需先设计历史 analysis 状态和快照兼容。
- 全量回归 60 项：51 通过、1 个既有 DATA-001 失败、8 项未验证，P0/P1 为 0；TypeScript、Renderer/Main/Preload/Worker 生产构建通过。

## 2026-07-30 · 发布前系统化复验（待决）

- ISSUE-007 监听生命周期 14/14 通过；Hash 停滞与取消连续 3 轮通过，取消分别为 10ms、7ms、7ms，隔离夹具和数据库均完成清理。
- 复验发现取消后 Windows 文件句柄存在极短关闭竞态；`calculateFileHash()` 现在会在 `destroy()` 后等待真实 `close` 事件，取消 Promise 不再早于文件描述符释放。
- 完整验收 60 项中 51 通过、1 失败、8 未验证，P0/P1 为 0；唯一失败仍是既有 DATA-001：历史成功详情只统计前 5 个文件类型，100 个文件仅汇总 90 个。
- TypeScript 严格检查及 Renderer/Main/Preload/Worker 生产构建通过；发布配置已准备为 `LocalFlow 0.1.0 / com.localflow.desktop`。
- 因用户要求“没有问题才提交并打包”，当前尚未执行 Git 提交和最终安装包生成，等待确认修复 DATA-001 或接受该已知 P2。

## 2026-07-30 · DATA-001 修复与发布验收

- 历史成功详情不再对类型分组直接 `LIMIT 5`；保留占用最大的 4 个明确类型，将剩余类型与原有其他类按真实数量和大小合并为“其他”，页面仍最多 5 行。
- 新增 DATA-001-SIZE 回归，确保分类文件数、分类总大小分别与任务快照完全一致，同时保持现有详情布局上限。
- 完整验收 61 项：53 通过、0 失败、8 项人工边界未验证，功能完整度 86.89%；P0/P1/P2 为 0，仅保留不影响真实结果的既有 P3 文案问题。
- 10,000 文件中位数 4.07s，30,000 文件中位数 12.94s，约 3GB 混合目录中位数 6.35s；取消响应 8.99ms。
- TypeScript、Renderer/Main/Preload/Worker 生产构建通过；发布元数据统一为 `LocalFlow 0.1.0`，应用 ID 为 `com.localflow.desktop`。
- 打包冒烟发现并移除 Vite 模板标题与 favicon，窗口标题改为 LocalFlow；补充发布 description/author。项目仍缺少品牌 `.ico`，安装包暂用 Electron 默认图标。
- Windows x64 NSIS 安装包生成于 `release/0.1.0/LocalFlow-Windows-0.1.0-Setup.exe`，大小 81,844,716 bytes，SHA-256 为 `3B4823D6B232B4391E5DA5F62E06FD525794908D8AD70C24E5CFE92CA312A3AE`。
- 解包版冒烟验证窗口标题、首页、Preload 白名单、Electron 30.5.1 与应用版本 0.1.0 正常；better-sqlite3 原生模块已解包。安装包未代码签名，发布前会触发 Windows SmartScreen 风险提示。

## 2026-07-30 · Windows 安装包体积优化

- `electron-builder.json5` 启用 `maximum` 压缩，并通过 `electronLanguages` 仅保留 `en-US` 与 `zh-CN` 两套 Chromium 语言资源。
- 排除已被 Vite 编译进 Renderer 产物的 Vue、Pinia 及其编译期依赖，避免它们再次作为生产 `node_modules` 写入 ASAR。
- `better-sqlite3` 只保留运行时代码、`bindings` 和 Electron ABI 对应的原生 `.node` 文件，排除源码、SQLite C 源码和仅安装阶段使用的预编译下载工具。
- Windows NSIS 安装包由 81,844,716 bytes（78.05 MiB）降至 71,064,425 bytes（67.77 MiB），减少 10,780,291 bytes，约 13.17%。
- `win-unpacked` 由 294,564,463 bytes 降至 230,419,590 bytes，减少约 21.78%；语言资源由 37.39 MiB 降至 0.87 MiB，`app.asar` 由 25.02 MiB 降至 0.37 MiB。
- 完整 TypeScript、Renderer、Main、Preload、Worker 与 NSIS 构建通过；解包应用启动 8 秒保持运行，成功创建 SQLite 数据库，原生模块存在且 stderr 为空。
- 新安装包 SHA-256：`D3E5B1348ACCAECE3CDF1F60353B512F89F34D72740851C850BFC799B8841B46`。
