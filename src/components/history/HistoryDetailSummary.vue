<script setup lang="ts">
import { computed } from 'vue'
import type { HistoryTaskDetail } from '../../../shared/types'
import AppIcon from '../AppIcon.vue'
import { formatBytes, formatDateTime, formatDuration } from './historyDetailFormat'

const props = defineProps<{ detail: HistoryTaskDetail }>()

defineEmits<{
  copyTaskId: []
  openRoot: []
  rescan: []
}>()

const partial = computed(() => props.detail.status !== 'success')
const endingLabel = computed(() => ({
  success: '完成时间',
  cancelled: '取消时间',
  failed: '失败时间'
}[props.detail.status]))
const fileLabel = computed(() => partial.value ? '已读取文件' : '文件数量')
const folderLabel = computed(() => partial.value ? '已读取文件夹' : '文件夹数量')
const sizeLabel = computed(() => partial.value ? '已读取大小' : '占用空间')
</script>

<template>
  <section class="detail-summary-card">
    <div class="detail-task-meta">
      <span class="detail-folder-badge"><AppIcon name="folder" :size="28" /></span>
      <div class="detail-task-fields">
        <h2>LocalFlow 项目扫描</h2>
        <dl>
          <div>
            <dt>扫描目录</dt>
            <dd class="detail-value-box" :title="detail.rootPath">{{ detail.rootPath }}</dd>
          </div>
          <div><dt>扫描时间</dt><dd>{{ formatDateTime(detail.startedAt) }}</dd></div>
          <div><dt>{{ endingLabel }}</dt><dd>{{ formatDateTime(detail.endedAt) }}</dd></div>
          <div>
            <dt>任务 ID</dt>
            <dd class="detail-value-box">
              <span>{{ detail.taskId }}</span>
              <button type="button" title="复制任务 ID" @click="$emit('copyTaskId')">
                <AppIcon name="copy" :size="16" />
              </button>
            </dd>
          </div>
        </dl>
      </div>
    </div>

    <div class="detail-summary-stats">
      <article>
        <span><AppIcon name="file" :size="24" /></span>
        <div><small>{{ fileLabel }}</small><strong>{{ detail.fileCount.toLocaleString() }}</strong></div>
      </article>
      <article>
        <span><AppIcon name="folder" :size="24" /></span>
        <div><small>{{ folderLabel }}</small><strong>{{ detail.folderCount.toLocaleString() }}</strong></div>
      </article>
      <article>
        <span><AppIcon name="pie" :size="24" /></span>
        <div>
          <small>{{ sizeLabel }}</small>
          <strong>{{ formatBytes(detail.totalBytes) }}<em v-if="partial">（部分）</em></strong>
        </div>
      </article>
      <article>
        <span><AppIcon name="clock" :size="24" /></span>
        <div><small>扫描耗时</small><strong>{{ formatDuration(detail.durationMs) }}</strong></div>
      </article>
    </div>

    <div class="detail-summary-actions">
      <button class="detail-primary-action" type="button" @click="$emit('rescan')">重新扫描</button>
      <button type="button" @click="$emit('openRoot')">打开扫描目录</button>
      <button type="button" disabled aria-label="暂无更多操作"><AppIcon name="more" :size="20" /></button>
    </div>
  </section>
</template>
