# Day1 Electron学习记录

## 问题1：window.electronAPI不存在

原因：
Renderer无法直接感知preload暴露的API。

解决：
通过d.ts扩展Window类型。


## 问题2：electronAPI undefined

原因：
BrowserWindow没有正确加载preload。


排查流程：

Vue
↓
preload
↓
IPC
↓
main


## 问题3：为什么不能暴露ipcRenderer

原因：

Renderer获得完整IPC权限后，
可能调用任意主进程能力。

生产环境应该暴露业务API。
