<script setup lang="ts">
import { computed } from 'vue'
import type { HistoryTaskDetail } from '../../../shared/types'
import AppIcon from '../AppIcon.vue'
import { formatBytes, formatDateTime, formatDuration } from './historyDetailFormat'

const props = defineProps<{ detail: HistoryTaskDetail }>()
defineEmits<{ copyError: [] }>()

const failed = computed(() => props.detail.status === 'failed')
const stateTitle = computed(() => failed.value ? '扫描失败' : '扫描已取消')
const stateDescription = computed(() => failed.value
  ? '扫描过程中发生异常，未能生成完整的文件分析结果。'
  : '该任务由用户主动停止，未生成完整的文件分析结果。')
const sideTitle = computed(() => failed.value ? '失败前的扫描信息' : '停止前的扫描信息')
const timeLabel = computed(() => failed.value ? '失败时间' : '取消时间')
const failurePathLabel = computed(() => (
  props.detail.errorCode === 'EACCES' || props.detail.errorCode === 'EPERM'
    ? '访问被拒绝'
    : '相关路径'
))
</script>

<template>
  <section :class="['detail-incomplete-card', { 'is-failed': failed }]">
    <div class="detail-incomplete-state">
      <div class="detail-state-illustration" aria-hidden="true">
        <span class="detail-paper one" /><span class="detail-paper two" />
        <span class="detail-folder-art"><AppIcon name="folder" :size="54" /></span>
        <span class="detail-state-mark">
          <AppIcon :name="failed ? 'alert' : 'minusCircle'" :size="30" />
        </span>
      </div>
      <h2>{{ stateTitle }}</h2>
      <p>{{ stateDescription }}</p>
      <dl>
        <div><dt>扫描目录</dt><dd :title="detail.rootPath">{{ detail.rootPath }}</dd></div>
        <div><dt>{{ timeLabel }}</dt><dd>{{ formatDateTime(detail.failedAt || detail.endedAt) }}</dd></div>
      </dl>
      <div v-if="failed" class="detail-failure-box">
        <AppIcon name="alert" :size="22" />
        <div>
          <strong>失败原因</strong>
          <p>{{ detail.errorMessage || '扫描任务未能完成。' }}</p>
          <small v-if="detail.failedPath" :title="detail.failedPath">{{ failurePathLabel }}：{{ detail.failedPath }}</small>
        </div>
        <button type="button" @click="$emit('copyError')">复制错误信息</button>
      </div>
      <p v-else class="detail-partial-note">
        <AppIcon name="info" :size="18" />以下信息仅反映停止前已读取的部分数据。
      </p>
    </div>

    <div class="detail-incomplete-stats">
      <h2>{{ sideTitle }}</h2>
      <p>以下数据为任务{{ failed ? '失败' : '停止' }}前已读取的部分信息，并非完整扫描结果。</p>
      <div class="detail-partial-grid">
        <article><span><AppIcon name="file" :size="23" /></span><div><small>已读取文件</small><strong>{{ detail.fileCount.toLocaleString() }}</strong></div></article>
        <article><span><AppIcon name="folder" :size="23" /></span><div><small>已读取文件夹</small><strong>{{ detail.folderCount.toLocaleString() }}</strong></div></article>
        <article><span><AppIcon name="pie" :size="23" /></span><div><small>已读取大小</small><strong>{{ formatBytes(detail.totalBytes) }}<em>（部分）</em></strong></div></article>
        <article><span><AppIcon name="clock" :size="23" /></span><div><small>扫描耗时</small><strong>{{ formatDuration(detail.durationMs) }}</strong></div></article>
      </div>
      <div class="detail-incomplete-notice">
        <AppIcon name="info" :size="22" />
        <div><strong>未生成完整结果</strong><p>文件类型分布、主要目录占用和大文件排行<br>需要完成扫描后才能查看。</p></div>
      </div>
    </div>
  </section>
</template>
