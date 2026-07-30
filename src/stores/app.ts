import { defineStore } from 'pinia'

let toastTimer: number | undefined

export const useAppStore = defineStore('app', {
  state: () => ({ commandOpen: false, scanning: false, scanProgress: 0, toast: '', sidebarCollapsed: localStorage.getItem('localflow-sidebar-collapsed') === 'true' }),
  actions: {
    async toggleSidebar() {
   const systeminfo =   await window.electronAPI.getSystemInfo()
   console.log('systeminfo',systeminfo)
      this.sidebarCollapsed = !this.sidebarCollapsed
      localStorage.setItem('localflow-sidebar-collapsed', String(this.sidebarCollapsed))
    },
    notify(message: string) {
      this.toast = message
      if (toastTimer !== undefined) window.clearTimeout(toastTimer)
      toastTimer = window.setTimeout(() => {
        this.toast = ''
        toastTimer = undefined
      }, 2400)
    },
    startScan() {
      if (this.scanning) return
      this.scanning = true; this.scanProgress = 8
      const timer = window.setInterval(() => {
        this.scanProgress = Math.min(100, this.scanProgress + Math.ceil(Math.random() * 13))
        if (this.scanProgress >= 100) { window.clearInterval(timer); this.scanning = false; this.notify('扫描完成，发现 23 个可优化项目') }
      }, 320)
    },
  },
})
