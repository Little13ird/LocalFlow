# LocalFlow Design System

## 1. 文档目的

本文档定义 LocalFlow 所有页面和组件共用的视觉规范。

所有页面、组件和 Agent UI 任务必须优先使用本文档中的 Design Token，不得在组件中随意创建颜色、圆角、阴影、字号和动画参数。

页面具体坐标、尺寸和排列方式由对应页面规格文档定义。

---

## 2. 产品视觉方向

关键词：

- 清爽
- 轻量
- 安静
- 专业
- 现代桌面工具
- 克制的科技感
- 清晰的信息层级
- 低干扰动画

避免：

- 传统电脑管家风格
- 杀毒软件风格
- 高饱和渐变
- 荧光色
- 复杂数据大屏
- 过度玻璃拟态
- 厚重阴影
- 彩色 3D 图标
- 密集的小卡片
- 夸张动画

---

## 3. 颜色系统

### 3.1 基础颜色

```css
:root {
  --lf-color-bg-app: #f5f7fb;
  --lf-color-bg-sidebar: #fafbfe;
  --lf-color-bg-card: #ffffff;
  --lf-color-bg-muted: #f3f5f9;
  --lf-color-bg-hover: #f7f8ff;

  --lf-color-primary: #5b6cf9;
  --lf-color-primary-hover: #4d5de5;
  --lf-color-primary-active: #414fc8;
  --lf-color-primary-soft: #eef0ff;

  --lf-color-text-primary: #1d2433;
  --lf-color-text-secondary: #687083;
  --lf-color-text-tertiary: #98a0b2;
  --lf-color-text-disabled: #b7bdca;
  --lf-color-text-inverse: #ffffff;

  --lf-color-border: #e5e9f1;
  --lf-color-border-strong: #d8deea;

  --lf-color-success: #22a06b;
  --lf-color-success-soft: #eaf8f2;

  --lf-color-warning: #d97706;
  --lf-color-warning-soft: #fff5e6;

  --lf-color-danger: #d64545;
  --lf-color-danger-hover: #c43838;
  --lf-color-danger-soft: #fff0f0;
}