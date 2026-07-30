<script setup lang="ts">
import AppIcon from '../AppIcon.vue'
import type { HistorySortMode } from './history.types'

defineProps<{
  query: string
  sort: HistorySortMode
  clearDisabled?: boolean
}>()

const emit = defineEmits<{
  'update:query': [value: string]
  'update:sort': [value: HistorySortMode]
  clear: []
}>()

const updateQuery = (event: Event) => {
  emit('update:query', (event.target as HTMLInputElement).value)
}

const updateSort = (event: Event) => {
  emit('update:sort', (event.target as HTMLSelectElement).value as HistorySortMode)
}
</script>

<template>
  <div class="history-toolbar">
    <label class="history-search">
      <AppIcon name="search" :size="18" />
      <input
        :value="query"
        type="search"
        placeholder="搜索文件夹名称或路径"
        aria-label="搜索历史记录"
        @input="updateQuery"
      />
    </label>

    <div class="history-toolbar-actions">
      <label class="history-sort">
        <select :value="sort" aria-label="历史记录排序方式" @change="updateSort">
          <option value="newest">按扫描时间排序</option>
          <option value="oldest">按最早时间排序</option>
          <option value="largest">按占用空间排序</option>
        </select>
        <AppIcon name="chevron" :size="16" />
      </label>
      <button
        class="history-clear"
        type="button"
        :disabled="clearDisabled"
        @click="$emit('clear')"
      >
        <AppIcon name="trash" :size="17" />
        清空历史
      </button>
    </div>
  </div>
</template>
