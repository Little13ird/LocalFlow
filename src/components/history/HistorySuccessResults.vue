<script setup lang="ts">
import { computed } from 'vue'
import type { HistoryTaskDetail, HistoryTaskFilesPage } from '../../../shared/types'
import AppIcon from '../AppIcon.vue'
import { formatBytes, formatFileType } from './historyDetailFormat'

const props = defineProps<{
  detail: HistoryTaskDetail
  files: HistoryTaskFilesPage
  loading: boolean
  error?: string
}>()

defineEmits<{
  page: [page: number]
  showFile: [path: string]
  retry: []
}>()

const palette = [
  'var(--lf-chart-1)',
  'var(--lf-chart-2)',
  'var(--lf-chart-3)',
  'var(--lf-chart-4)',
  'var(--lf-chart-5)'
]
const donutStyle = computed(() => {
  let start = 0
  const stops = props.detail.categories.map((item, index) => {
    const end = start + item.percentage
    const stop = `${palette[index % palette.length]} ${start}% ${end}%`
    start = end
    return stop
  })
  if (start < 100) stops.push(`var(--lf-divider) ${start}% 100%`)
  return { background: `conic-gradient(${stops.join(', ')})` }
})
const pages = computed(() => Math.max(1, Math.ceil(props.files.total / props.files.pageSize)))
const directoryOf = (filePath: string, name: string) =>
  filePath.slice(0, Math.max(0, filePath.length - name.length)).replace(/[\\/]$/, '') || '—'
</script>

<template>
  <div class="detail-success-results">
    <div class="detail-analysis-grid">
      <section class="detail-result-card detail-category-card">
        <h2>文件类型分布</h2>
        <div class="detail-category-body">
          <div class="detail-donut" :style="donutStyle">
            <div><strong>{{ formatBytes(detail.totalBytes) }}</strong><span>总大小</span></div>
          </div>
          <ul>
            <li v-for="(item, index) in detail.categories" :key="item.key">
              <i :style="{ background: palette[index % palette.length] }" />
              <span>{{ item.label }}</span>
              <strong>{{ formatBytes(item.totalBytes) }}</strong>
              <em>{{ item.percentage.toFixed(1) }}%</em>
            </li>
          </ul>
        </div>
      </section>

      <section class="detail-result-card detail-directory-card">
        <h2>主要目录占用</h2>
        <ul>
          <li v-for="item in detail.directories" :key="item.path">
            <span class="detail-directory-name"><AppIcon name="folder" :size="17" />{{ item.name }}</span>
            <span class="detail-directory-bar"><i :style="{ width: `${Math.max(2, item.percentage)}%` }" /></span>
            <strong>{{ formatBytes(item.totalBytes) }}</strong>
            <em>{{ item.percentage.toFixed(1) }}%</em>
          </li>
        </ul>
      </section>
    </div>

    <section class="detail-result-card detail-large-files">
      <h2>大文件排行</h2>
      <div class="detail-file-table" role="table" aria-label="大文件排行">
        <div class="detail-file-head" role="row">
          <span>文件名称</span><span>文件类型</span><span>所在目录</span>
          <span>文件大小</span><span>最后修改时间</span><span>操作</span>
        </div>
        <div v-if="loading" class="detail-file-state">正在加载文件结果…</div>
        <div v-else-if="error" class="detail-file-state is-error">
          {{ error }}<button type="button" @click="$emit('retry')">重新加载</button>
        </div>
        <div v-else-if="files.items.length === 0" class="detail-file-state">该任务没有达到大文件标准的文件</div>
        <div v-else class="detail-file-body">
          <div v-for="file in files.items" :key="file.id" class="detail-file-row" role="row">
            <span class="detail-file-name" :title="file.name"><AppIcon name="file" :size="18" />{{ file.name }}</span>
            <span>{{ formatFileType(file.type) }}</span>
            <span class="detail-file-path" :title="directoryOf(file.path, file.name)">{{ directoryOf(file.path, file.name) }}</span>
            <span>{{ formatBytes(file.size) }}</span>
            <span>{{ new Date(file.modifyTime).toLocaleDateString('zh-CN') }}</span>
            <button type="button" @click="$emit('showFile', file.path)">在资源管理器中显示</button>
          </div>
        </div>
      </div>
      <footer v-if="pages > 1" class="detail-pagination">
        <button type="button" :disabled="files.page <= 1" @click="$emit('page', files.page - 1)">上一页</button>
        <span>{{ files.page }} / {{ pages }}</span>
        <button type="button" :disabled="files.page >= pages" @click="$emit('page', files.page + 1)">下一页</button>
      </footer>
    </section>
  </div>
</template>
