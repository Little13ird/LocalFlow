# Component Map

| UI 元素 | 必须使用 |
|---|---|
| 页面布局 | AppLayout.vue |
| 左侧导航 | AppSidebar.vue |
| 页面标题 | PageHeader.vue |
| 主按钮 | AppButton.vue |
| 普通卡片 | AppCard.vue |
| 空状态 | AppEmpty.vue |
| 开关 | AppSwitch.vue |
| 下拉框 | AppSelect.vue |
| 危险操作按钮 | AppButton type="danger-outline" |
| 图标 | 当前项目图标库 |

禁止创建：

- HistoryButton.vue
- SettingsButton.vue
- SettingsCardBase.vue
- 第二个 Sidebar
- 页面专属 Switch 基础组件

只有现有组件无法表达明确业务结构时，才允许创建业务组件。