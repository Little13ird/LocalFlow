<script setup lang="ts">
import HistoryEmpty from './HistoryEmpty.vue'
import HistoryRow from './HistoryRow.vue'
import type { HistoryLoadStatus, HistoryRecord } from './history.types'

defineProps<{
  records: HistoryRecord[]
  status: HistoryLoadStatus
  errorMessage?: string
}>()

const emit = defineEmits<{
  view: [record: HistoryRecord]
  rescan: [record: HistoryRecord]
  remove: [record: HistoryRecord]
}>()
</script>

<template>
  <div class="history-table" role="table" aria-label="扫描历史记录">
    <div class="history-table-head" role="row">
      <span role="columnheader">扫描目录</span>
      <span role="columnheader">扫描时间</span>
      <span role="columnheader">文件数量</span>
      <span role="columnheader">占用空间</span>
      <span role="columnheader">扫描耗时</span>
      <span role="columnheader">状态</span>
      <span role="columnheader">操作</span>
    </div>

    <div v-if="status === 'loading'" class="history-state" role="status">
      正在加载扫描记录…
    </div>
    <div v-else-if="status === 'error'" class="history-state history-state-error" role="alert">
      <strong>历史记录加载失败</strong>
      <span>{{ errorMessage || '请稍后重试' }}</span>
    </div>
    <HistoryEmpty v-else-if="records.length === 0" />
    <div v-else class="history-table-body" role="rowgroup">
      <HistoryRow
        v-for="record in records"
        :key="record.id"
        :record="record"
        @view="emit('view', $event)"
        @rescan="emit('rescan', $event)"
        @remove="emit('remove', $event)"
      />
    </div>
  </div>
</template>
