# LocalFlow Agent 开发约束

## 技术栈

- Electron
- Vue 3
- TypeScript
- Vite
- CSS / SCSS
- 不引入新的 UI 框架

## 架构边界

- Renderer 只负责界面和交互
- Renderer 不得直接使用 Node.js API
- 系统能力必须经过 preload 和 IPC
- Main 负责窗口和能力调度
- Services 负责文件扫描及业务逻辑
- Shared 只存放类型、常量和协议

## UI 开发边界

开发 UI 页面时：

- 不修改 Electron Main
- 不修改 Preload
- 不修改 IPC
- 不修改 Services
- 不修改 Shared 协议
- 不修改已有路由结构
- 不改变已有产品功能
- 不增加设计图中不存在的功能
- 不修改扫描首页
- 不重新设计侧边栏
- 不重新设计 Logo
- 不引入新的图标库
- 不安装新的依赖
- 不创建第二套基础组件

## 视觉规则

所有页面必须复用：

- AppLayout
- AppSidebar
- PageHeader
- AppButton
- AppCard
- AppEmpty
- AppSwitch
- AppSelect

所有颜色、圆角、字体、阴影和间距必须使用现有 Design Token。

禁止：

- 页面内硬编码新的品牌色
- 渐变主按钮
- 厚重阴影
- 玻璃拟态
- 彩色 3D 图标
- 大量绝对定位
- 页面整体缩放
- 使用 transform: scale() 强行匹配设计图

## 修改范围

每次任务只能修改用户明确允许的文件。

发现需要修改范围之外的内容时：

1. 停止修改
2. 说明原因
3. 等待确认

不得自行扩大任务范围。

## 执行原则

- 先读取规范和现有代码
- 优先复用已有组件
- 页面结构使用 Flex 或 Grid
- 仅装饰性局部元素允许绝对定位
- 不进行与当前任务无关的重构
- 不顺手优化其他页面
- 不修改无关命名
- 不批量格式化无关文件

## 验收标准

- 固定视口 1440 × 900
- 页面无横向滚动
- TypeScript 检查通过
- 控制台无错误
- 主要区域位置误差不超过 4px
- 主要卡片尺寸误差不超过 3px
- 间距误差不超过 3px
- 字号和行高与规范一致
- 页面风格与扫描首页一致