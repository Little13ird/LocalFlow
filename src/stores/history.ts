import { defineStore } from 'pinia'
import type { ScanHistoryRecord } from '../../shared/types'

interface HistoryState {
  records: ScanHistoryRecord[]
  loading: boolean
  error: string
}

export const useHistoryStore = defineStore('history', {
  state: (): HistoryState => ({
    records: [],
    loading: false,
    error: ''
  }),
  actions: {
    async fetchHistory() {
      if (this.loading) return
      this.loading = true
      this.error = ''
      try {
        this.records = await window.electronAPI.getScanHistory()
      } catch (error) {
        this.error = error instanceof Error ? error.message : '历史记录加载失败'
        throw error
      } finally {
        this.loading = false
      }
    },
    async refreshHistory() {
      await this.fetchHistory()
    },
    async clearHistory() {
      await window.electronAPI.clearScanHistory()
      this.records = []
      this.error = ''
    }
  }
})
