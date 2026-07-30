# LocalFlow Shared Layout

## Canvas

设计基准：1440 × 900。

## Sidebar

- 固定宽度：216px
- 高度：100vh
- 背景：var(--lf-bg-sidebar)
- 右侧边框：1px solid var(--lf-border)
- 不允许页面单独修改侧边栏宽度

## Main

- margin-left：216px
- 页面内边距：40px
- 内容宽度：calc(100% - 80px)
- 最大设计内容宽度：1152px

## Header

- 页面标题位于内容区顶部
- 标题与副标题间距：6px
- Header 与正文间距：32px
- 页面操作按钮放在 Header 右侧

## Navigation

导航顺序固定：

1. 扫描
2. 任务历史
3. 设置

当前页面仅改变选中状态，不改变导航结构。

## Responsive

本轮仅还原 1440 × 900 桌面基准。

不得擅自：

- 折叠侧边栏
- 增加移动端导航
- 改成顶部导航
- 调整 Logo