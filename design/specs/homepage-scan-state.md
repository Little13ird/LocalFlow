# LocalFlow 首页扫描状态扩展规范

## 修改目标

基于当前首页「未选择文件夹状态」进行状态扩展。

不要重新设计首页。

只增加扫描状态变化。


---

## 已有设计资源

参考图片：

design/references/

- scan-loading.png
- scan-success.png
- scan-failed.png
- scan-cancel.png


这些图片是最终 UI 标准。

实现要求：

页面还原精度：
1px 级别


---

# 页面状态流转

首页状态由扫描状态控制。


状态：

idle

未选择文件夹


↓

scanning

扫描中


↓

success

扫描完成


↓

failed

扫描失败


↓

cancelled

扫描取消



---

# 交互要求


当前首页：

idle 状态


用户点击：

「选择文件夹」


流程：

1. 调用已有选择文件夹逻辑

2. 文件夹选择成功

3. 更新 scanStatus=scanning

4. 首页立即切换为 scan-loading 状态


不要跳转新页面。


---

# UI修改范围


允许修改：

- 首页主内容区域
- 状态卡片内容
- 数据展示区域
- 操作按钮


禁止修改：

- 左侧导航
- Logo
- 页面整体布局
- 页面宽度
- Header结构
- 全局颜色
- 字体规范
- 间距规范


---

# 状态页面要求


## scanning

使用：

scan-loading.png


替换：

首页主卡片区域


展示：

- 当前扫描路径
- 扫描进度
- 已扫描文件数量
- 当前扫描状态
- 取消按钮


---

## success

使用：

scan-success.png


展示：

- 扫描完成
- 文件统计
- 问题数量
- 查看结果按钮


---

## failed

使用：

scan-failed.png


展示：

- 扫描失败原因
- 错误提示
- 重新扫描按钮


---

## cancelled

使用：

scan-cancel.png


展示：

- 用户取消扫描
- 已完成扫描数量
- 继续扫描
- 重新扫描


---

# 历史区域


历史列表已经存在设计规范。

根据扫描任务状态展示。

首页：

未展示历史详情。


历史详情不在本次任务范围。


---

# 开发要求


必须：

复用已有组件。

不要新建重复布局。


优先：

修改状态组件。

例如：

ScanHomeContent


根据：

scanStatus


渲染不同状态。


推荐：

enum:

idle

scanning

success

failed

cancelled


---

# 数据要求


当前阶段使用 mock 数据。

禁止写死 UI。


例如：

错误：

const progress=80


正确：

const scanData = await getScanStatus()


---

# 验收标准


1. idle 页面与当前页面视觉无变化

2. 点击选择文件夹后进入扫描状态

3. 四个状态与参考图视觉一致

4. 左侧导航完全不变

5. 页面布局不变化

6. 代码结构支持未来真实扫描接口