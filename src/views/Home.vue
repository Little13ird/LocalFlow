<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { scanProgressResult } from '../../shared/types'
import RecentScanEmpty from '../components/RecentScanEmpty.vue'
import RecentScanList from '../components/RecentScanList.vue'
import ScanEmptyHero from '../components/ScanEmptyHero.vue'
import ScanInsight from '../components/ScanInsight.vue'
import ScanStateCard from '../components/ScanStateCard.vue'
import ScanSuggestionCard from '../components/ScanSuggestionCard.vue'
import { useAppStore } from '../stores/app'
import { useScanStore } from '../stores/scan'
import { useHistoryStore } from '../stores/history'

const appStore = useAppStore()
const scanStore = useScanStore()
const historyStore = useHistoryStore()
const lastTaskSnapshot = ref<scanProgressResult | null>(null)

type ScanHomeStatus = 'idle' | 'scanning' | 'success' | 'failed' | 'cancelled'

watch(() => scanStore.activeTask, (task) => {
  if (task) lastTaskSnapshot.value = { ...task, files: [...task.files] }
}, { immediate: true })

const displayedTask = computed(() => scanStore.activeTask ?? lastTaskSnapshot.value)
const scanStatus = computed<ScanHomeStatus>(() => {
  if (scanStore.activeTask?.status === 'running') return 'scanning'
  if (scanStore.activeTask?.status === 'completed') return 'success'
  if (scanStore.activeTask?.status === 'canceled') return 'cancelled'
  if (scanStore.errorMessage) return 'failed'
  return 'idle'
})

const headerCopy = computed(() => ({
  idle: ['扫描文件', '了解文件夹的空间占用与文件类型分布'],
  scanning: ['扫描文件', '正在分析文件夹中的文件数量、空间占用和文件类型'],
  success: ['扫描结果', `已完成对 ${scanStore.activePath || '所选文件夹'} 的文件扫描`],
  failed: ['扫描文件', '扫描过程中出现异常，任务已停止'],
  cancelled: ['扫描文件', '本次文件夹扫描已停止']
}[scanStatus.value]))

const stateLabel = computed(() => ({
  scanning: '扫描中',
  success: '已完成',
  failed: '扫描失败',
  cancelled: '已取消'
}[scanStatus.value as Exclude<ScanHomeStatus, 'idle'>]))

const suggestions = [
  {
    icon: 'trash',
    title: '可清理建议',
    description: '发现可能不再需要的文件，并估算可释放的空间。'
  },
  {
    icon: 'scan',
    title: '文件整理建议',
    description: '根据文件类型和所在位置，提供更清晰的归档方案。'
  },
  {
    icon: 'pie',
    title: '空间优化建议',
    description: '定位占用空间较多的文件和目录，帮助用户优先处理存储问题。'
  }
]

const handleSelectFolder = async () => {
  try {
    await scanStore.chooseAndStart()
  } catch {
    appStore.notify(scanStore.errorMessage || '扫描失败，请稍后重试')
  }
}

const handleCancel = async () => {
  if (!window.confirm('停止当前扫描？已读取的数据会保存为部分历史记录。')) return
  try {
    const result = await scanStore.cancel()
    if (result?.historySaveFailed) {
      appStore.notify('扫描已停止，但历史记录保存失败。')
    } else if (result && !result.success) {
      appStore.notify(result.message || '扫描任务已结束')
    }
  } catch {
    appStore.notify('停止扫描失败，请稍后重试')
  }
}

const handleViewResult = async () => {
  await nextTick()
  document.querySelector('.scan-insight')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

onMounted(() => {
  historyStore.fetchHistory().catch(() => undefined)
})
</script>

<template>
  <div class="scan-page scan-home-page">
    <header class="scan-page-header">
      <div>
        <h1>{{ headerCopy[0] }}</h1>
        <p>{{ headerCopy[1] }}</p>
      </div>
      <span v-if="scanStatus !== 'idle'" :class="['scan-page-status', `is-${scanStatus}`]">
        <i />{{ stateLabel }}
      </span>
    </header>

    <ScanEmptyHero
      v-if="scanStatus === 'idle'"
      :disabled="scanStore.isScanning"
      @select="handleSelectFolder"
    />

    <ScanStateCard
      v-else
      :status="scanStatus"
      :folder-path="scanStore.activePath"
      :progress="displayedTask?.progress ?? 0"
      :scanned-count="displayedTask?.scannedCount ?? 0"
      :success-count="displayedTask?.successCount ?? 0"
      :error-count="displayedTask?.errorCount ?? 0"
      :error-message="scanStore.errorMessage"
      :total-size="scanStatus === 'success' ? scanStore.analysis?.totalSize : displayedTask?.totalBytes"
      @cancel="handleCancel"
      @retry="handleSelectFolder"
      @select="handleSelectFolder"
      @view="handleViewResult"
    />

    <section v-if="scanStatus === 'idle'" class="scan-capabilities" aria-labelledby="scan-capabilities-title">
      <h2 id="scan-capabilities-title">扫描后，LocalFlow 可以帮助你</h2>
      <div class="scan-capability-grid">
        <ScanSuggestionCard
          v-for="suggestion in suggestions"
          :key="suggestion.title"
          v-bind="suggestion"
        />
      </div>
    </section>

    <ScanInsight
      v-if="scanStore.analysisStatus !== 'idle'"
      :status="scanStore.analysisStatus"
      :analysis="scanStore.analysis"
      :error-message="scanStore.errorMessage"
    />

    <section
      :class="['recent-scan-section', { 'is-after-state': scanStatus !== 'idle' }]"
      aria-labelledby="recent-scan-title"
    >
      <header class="recent-scan-header">
        <h2 id="recent-scan-title">最近扫描</h2>
        <router-link to="/activity">查看全部</router-link>
      </header>
      <p v-if="historyStore.loading && historyStore.records.length === 0" class="recent-scan-message">
        正在加载最近扫描…
      </p>
      <p v-else-if="historyStore.error && historyStore.records.length === 0" class="recent-scan-message is-error">
        最近扫描记录加载失败
        <button type="button" @click="historyStore.fetchHistory().catch(() => undefined)">重新加载</button>
      </p>
      <RecentScanList v-else-if="historyStore.records.length > 0" :records="historyStore.records" />
      <RecentScanEmpty v-else />
    </section>
  </div>
</template>
