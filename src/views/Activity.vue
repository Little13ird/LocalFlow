<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PageHeader from '../components/PageHeader.vue'
import AppIcon from '../components/AppIcon.vue'
import HistoryTable from '../components/history/HistoryTable.vue'
import HistoryToolbar from '../components/history/HistoryToolbar.vue'
import type {
  HistoryLoadStatus,
  HistoryRecord,
  HistorySortMode
} from '../components/history/history.types'
import { useAppStore } from '../stores/app'
import { useScanStore } from '../stores/scan'
import { useHistoryStore } from '../stores/history'
import { useRouter } from 'vue-router'
import { useSettingsStore } from '../stores/settings'

const appStore = useAppStore()
const scanStore = useScanStore()
const historyStore = useHistoryStore()
const router = useRouter()
const settingsStore = useSettingsStore()

const records = computed<HistoryRecord[]>(() => historyStore.records)
const loadStatus = computed<HistoryLoadStatus>(() => {
  if (historyStore.loading) return 'loading'
  if (historyStore.error) return 'error'
  return 'ready'
})
const loadError = computed(() => historyStore.error)
const searchQuery = ref('')
const sortMode = ref<HistorySortMode>('newest')

const visibleRecords = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const matched = query
    ? records.value.filter((record) => record.rootPath.toLocaleLowerCase().includes(query))
    : [...records.value]

  return matched.sort((left, right) => {
    if (sortMode.value === 'oldest') return left.startedAt - right.startedAt
    if (sortMode.value === 'largest') return right.totalBytes - left.totalBytes
    return right.startedAt - left.startedAt
  })
})

const totalFiles = computed(() => records.value.reduce((total, item) => total + item.fileCount, 0))
const totalBytes = computed(() => records.value.reduce((total, item) => total + item.totalBytes, 0))

const formatBytes = (bytes: number) => {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** unitIndex
  return `${value >= 10 || unitIndex === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`
}

const startNewScan = async () => {
  try {
    await scanStore.chooseAndStart()
  } catch {
    appStore.notify(scanStore.errorMessage || '扫描失败，请稍后重试')
  }
}

const clearHistory = async () => {
  if (!window.confirm('清空全部任务历史？不会删除电脑中的任何真实文件。')) return
  try {
    await historyStore.clearHistory()
    appStore.notify('任务历史已清空')
  } catch {
    appStore.notify('清空历史失败，请重试')
  }
}

const rescan = async (record: HistoryRecord) => {
  await router.push('/')
  scanStore.startPath(record.rootPath).catch(() => {
    appStore.notify(scanStore.errorMessage || '扫描失败，请稍后重试')
  })
}

const viewDetail = (record: HistoryRecord) => {
  return router.push({
    name: 'history-detail',
    params: { taskId: record.taskId }
  })
}

onMounted(() => {
  historyStore.fetchHistory().catch(() => undefined)
})
</script>

<template>
  <div class="scan-page history-page">
    <PageHeader
      class="scan-page-header"
      title="任务历史"
      subtitle="查看和管理最近的文件夹扫描记录"
      action="扫描新文件夹"
      @action="startNewScan"
    />

    <section class="history-summary" aria-label="历史扫描统计">
      <div class="history-metric">
        <span class="history-metric-icon"><AppIcon name="file" :size="23" /></span>
        <div>
          <span>历史记录</span>
          <strong>{{ records.length }} 条</strong>
        </div>
      </div>
      <div class="history-metric">
        <span class="history-metric-icon"><AppIcon name="scan" :size="23" /></span>
        <div>
          <span>累计扫描文件</span>
          <strong>{{ totalFiles.toLocaleString() }} 个</strong>
        </div>
      </div>
      <div class="history-metric">
        <span class="history-metric-icon"><AppIcon name="pie" :size="23" /></span>
        <div>
          <span>累计分析空间</span>
          <strong>{{ formatBytes(totalBytes) }}</strong>
        </div>
      </div>
      <p class="history-retention">最多保存最近 {{ settingsStore.values.historyLimit }} 条记录</p>
    </section>

    <section class="history-panel" aria-label="扫描历史记录">
      <HistoryToolbar
        v-model:query="searchQuery"
        v-model:sort="sortMode"
        :clear-disabled="records.length === 0"
        @clear="clearHistory"
      />
      <HistoryTable
        :records="visibleRecords"
        :status="loadStatus"
        :error-message="loadError"
        @view="viewDetail"
        @rescan="rescan"
      />
      <footer class="history-footer">
        已显示 {{ visibleRecords.length }} 条记录，最多保存最近 {{ settingsStore.values.historyLimit }} 条
      </footer>
    </section>
  </div>
</template>

<style src="../components/history/history.css"></style>
