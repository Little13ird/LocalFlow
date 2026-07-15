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
