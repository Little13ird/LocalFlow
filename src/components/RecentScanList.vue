<script setup lang="ts">
import { computed } from 'vue'
import type { ScanHistoryRecord } from '../../shared/types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  records: ScanHistoryRecord[]
}>()

const rows = computed(() => props.records.slice(0, 3).map((record) => {
  const date = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(record.endedAt).replace(/\//g, '-')
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unitIndex = record.totalBytes > 0
    ? Math.min(Math.floor(Math.log(record.totalBytes) / Math.log(1024)), units.length - 1)
    : 0
  const size = record.totalBytes > 0
    ? `${(record.totalBytes / 1024 ** unitIndex).toFixed(unitIndex === 0 ? 0 : 2)} ${units[unitIndex]}`
    : '0 B'

  return {
    ...record,
    date,
    size,
    partial: record.isPartial || record.status !== 'completed',
    statusLabel: {
      completed: '已完成',
      cancelled: '已取消',
      failed: '失败'
    }[record.status]
  }
}))
</script>

<template>
  <div class="recent-scan-list" role="list" aria-label="最近扫描记录">
    <div v-for="record in rows" :key="record.taskId" class="recent-scan-row" role="listitem">
      <span class="recent-scan-row-icon"><AppIcon name="folder" :size="20" /></span>
      <div class="recent-scan-directory">
        <strong>{{ record.name }}</strong>
        <small :title="record.rootPath">{{ record.rootPath }}</small>
      </div>
      <time>{{ record.date }}</time>
      <span>{{ record.fileCount.toLocaleString() }} 个<span v-if="record.partial">（部分）</span></span>
      <span>{{ record.size }}<span v-if="record.partial">（部分）</span></span>
      <span :class="['recent-scan-status', `is-${record.status}`]">{{ record.statusLabel }}</span>
    </div>
  </div>
</template>
