<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '../AppIcon.vue'
import type { HistoryRecord } from './history.types'

const props = defineProps<{
  record: HistoryRecord
}>()

defineEmits<{
  view: [record: HistoryRecord]
  rescan: [record: HistoryRecord]
  remove: [record: HistoryRecord]
}>()

const directoryName = computed(() => {
  const parts = props.record.rootPath.split(/[\\/]/).filter(Boolean)
  return parts.at(-1) || props.record.rootPath
})

const scannedAt = computed(() => new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit'
}).format(props.record.startedAt).replace(/\//g, '-'))

const totalSize = computed(() => {
  const bytes = props.record.totalBytes
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** unitIndex
  return `${value >= 10 || unitIndex === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`
})

const duration = computed(() => {
  const seconds = Math.max(0, Math.round(props.record.durationMs / 1000))
  if (seconds < 60) return `${seconds} 秒`
  return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`
})

const isPartial = computed(() => props.record.isPartial || props.record.status !== 'completed')
const statusLabel = computed(() => ({
  completed: '已完成',
  cancelled: '已取消',
  failed: '失败'
}[props.record.status]))
</script>

<template>
  <div class="history-row" role="row">
    <div class="history-directory" role="cell">
      <span class="history-folder-icon"><AppIcon name="folder" :size="20" /></span>
      <span>
        <strong>{{ directoryName }}</strong>
        <small :title="record.rootPath">{{ record.rootPath }}</small>
      </span>
    </div>
    <span role="cell">{{ scannedAt }}</span>
    <span role="cell">{{ record.fileCount.toLocaleString() }} 个<span v-if="isPartial">（部分）</span></span>
    <span role="cell">{{ totalSize }}<span v-if="isPartial">（部分）</span></span>
    <span role="cell">{{ duration }}</span>
    <span role="cell" :class="['history-status', `is-${record.status}`]">{{ statusLabel }}</span>
    <div class="history-row-actions" role="cell">
      <button type="button" @click="$emit('view', record)">
        <AppIcon name="search" :size="16" />查看
      </button>
      <button type="button" @click="$emit('rescan', record)">
        <AppIcon name="scan" :size="16" />重新扫描
      </button>
      <button
        class="history-remove"
        type="button"
        title="删除记录"
        aria-label="删除记录"
        @click="$emit('remove', record)"
      >
        <AppIcon name="trash" :size="16" />
      </button>
    </div>
  </div>
</template>
