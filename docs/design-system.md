# LocalFlow UI 设计系统

本文件是新增与修改 Renderer 页面时必须遵守的视觉标准。所有全局 Token 和可复用类定义在 `src/styles/design-system.scss`。

## 1. 主题色

- 主色：`--color-primary-500`，用于品牌识别与普通强调。
- 主按钮：`--color-primary-600`，hover 可使用 `--color-primary-700`。
- 淡色选中背景：`--color-primary-50` / `--color-primary-100`。
- 成功、警告、危险、信息：分别使用 `--color-success`、`--color-warning`、`--color-danger`、`--color-info`。
- 禁止在页面组件中新增无语义的蓝紫渐变；品牌渐变只用于 AI 核心视觉和 Logo。

## 2. 字体层级

| 用途 | Token | 字号 |
|---|---|---:|
| 大标题 | `--text-display` | 32px |
| 页面标题 | `--text-title` | 24px |
| 区域标题 | `--text-title-sm` | 18px |
| 强调标签 | `--text-label` | 15px |
| 正文 | `--text-body` | 14px |
| 次要正文 | `--text-body-sm` | 13px |
| 辅助说明 | `--text-caption` | 12px |

正文界面原则上不得小于 12px。只有极少量装饰性状态标签允许使用 10–11px，不得承载关键内容。

## 3. 间距与尺寸

- 使用 4px 网格：`--space-1` 到 `--space-12`。
- 页面内容 padding 固定为 32px。
- 控件最小高度 40px，普通点击区域建议不小于 36px。
- 页面布局优先使用 12px、16px、24px、32px 间距。

## 4. 圆角与阴影

- 控件：`--radius-control`（10px）。
- 小卡片：`--radius-card`（16px）。
- 面板：`--radius-panel`（20px）。
- Hero：`--radius-hero`（24px）。
- 默认卡片使用 `--shadow-soft`；hover 使用 `--shadow-card`；浮层使用 `--shadow-float`。

## 5. 公共样式

- 字体：`.text-display`、`.text-title`、`.text-title-sm`、`.text-body`、`.text-secondary`、`.text-caption`。
- 容器：`.surface-card`、`.surface-panel`。
- 交互卡片：`.interactive-card`。
- 主按钮：`.btn-primary`。

新增页面优先组合公共类；确需新增样式时必须引用 Token，禁止直接散落新的颜色、字号、阴影和间距数值。

## 6. 动效

- 快速反馈使用 `--duration-fast`。
- 卡片和布局变化使用 `--duration-normal` + `--ease-standard`。
- 必须保留 `prefers-reduced-motion` 降级支持。
