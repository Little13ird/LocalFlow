<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import ScanFolderIllustration from './ScanFolderIllustration.vue'

type ScanHomeStatus = 'scanning' | 'success' | 'failed' | 'cancelled'

const props = defineProps<{
  status: ScanHomeStatus
  folderPath: string
  progress: number
  scannedCount: number
  successCount: number
  errorCount: number
  errorMessage?: string
  totalSize?: number
}>()

defineEmits<{
  cancel: []
  retry: []
  select: []
  view: []
}>()

const content = computed(() => ({
  scanning: {
    title: '正在扫描文件夹',
    description: '正在读取文件信息，请保持 LocalFlow 运行。',
    detailTitle: '扫描信息',
    detailDescription: '以下数据会随扫描进度实时更新。',
    noticeTitle: '正在读取文件信息',
    noticeText: '扫描过程中可随时停止，已进入文件读取流程的数据会处理完成。'
  },
  success: {
    title: '扫描完成',
    description: '已成功读取文件夹中的文件和目录信息。',
    detailTitle: '本次扫描信息',
    detailDescription: '扫描统计已生成，AI 分析将在下方展示。',
    noticeTitle: '扫描结果已生成',
    noticeText: '你可以查看分析结果，或选择其他文件夹继续扫描。'
  },
  failed: {
    title: '扫描失败',
    description: '扫描过程中发生异常，未能生成完整的文件分析结果。',
    detailTitle: '失败前的扫描信息',
    detailDescription: '以下数据为任务失败前已经读取的部分信息。',
    noticeTitle: '未生成完整结果',
    noticeText: '请检查文件夹访问权限后重新扫描。'
  },
  cancelled: {
    title: '扫描已取消',
    description: '你已停止本次扫描，未生成完整的文件分析结果。',
    detailTitle: '停止前的扫描信息',
    detailDescription: '以下数据为任务停止前已经读取的信息。',
    noticeTitle: '未生成完整结果',
    noticeText: '临时扫描数据仅用于展示停止前的扫描进度。'
  }
}[props.status]))

const progressValue = computed(() => Math.min(100, Math.max(0, props.progress)))

const formatBytes = (bytes = 0) => {
  if (bytes <= 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const amount = bytes / 1024 ** index
  return `${amount >= 10 || index === 0 ? amount.toFixed(0) : amount.toFixed(2)} ${units[index]}`
}
</script>

<template>
  <section :class="['scan-state-card', `is-${status}`]">
    <div class="scan-state-primary">
      <div class="scan-state-heading">
        <span class="scan-state-visual" aria-hidden="true">
          <ScanFolderIllustration />
          <i>
            <b v-if="status === 'cancelled'">−</b>
            <AppIcon v-else :name="status === 'success' ? 'check' : status === 'failed' ? 'x' : 'scan'" :size="22" />
          </i>
        </span>
        <div>
          <h2>{{ content.title }}</h2>
          <p>{{ content.description }}</p>
        </div>
      </div>

      <div class="scan-state-path">
        <span>扫描目录</span>
        <strong :title="folderPath">{{ folderPath || '未获取到文件夹路径' }}</strong>
      </div>

      <template v-if="status === 'scanning'">
        <div :class="['scan-state-progress', { 'is-indeterminate': progressValue === 0 }]">
          <i :style="progressValue > 0 ? { width: `${progressValue}%` } : undefined" />
        </div>
        <p class="scan-state-progress-copy">已扫描 {{ scannedCount.toLocaleString() }} 个文件</p>
        <button class="scan-state-button is-primary" type="button" @click="$emit('cancel')">
          <AppIcon name="x" :size="17" />停止扫描
        </button>
      </template>

      <template v-else>
        <div v-if="status === 'failed'" class="scan-state-error">
          <AppIcon name="x" :size="18" />
          <div><strong>失败原因</strong><p>{{ errorMessage || '扫描任务执行失败，请稍后重试。' }}</p></div>
        </div>
        <p v-else-if="status === 'cancelled'" class="scan-state-temporary">
          已读取的临时数据不会作为完整扫描结果保存。
        </p>
        <div class="scan-state-actions">
          <button class="scan-state-button is-primary" type="button" @click="$emit('retry')">
            <AppIcon name="clock" :size="17" />重新扫描
          </button>
          <button class="scan-state-button" type="button" @click="$emit('select')">
            <AppIcon name="folder" :size="17" />扫描新文件夹
          </button>
          <button v-if="status === 'success'" class="scan-state-link" type="button" @click="$emit('view')">
            查看扫描结果
          </button>
        </div>
      </template>
    </div>

    <div class="scan-state-details">
      <header>
        <h3>{{ content.detailTitle }}</h3>
        <p>{{ content.detailDescription }}</p>
      </header>
      <div class="scan-state-metrics">
        <div><AppIcon name="file" :size="22" /><span>已扫描文件<strong>{{ scannedCount.toLocaleString() }}</strong></span></div>
        <div><AppIcon name="check" :size="22" /><span>成功读取<strong>{{ successCount.toLocaleString() }}</strong></span></div>
        <div><AppIcon name="pie" :size="22" /><span>已读取大小<strong>{{ formatBytes(totalSize) }}</strong></span></div>
        <div><AppIcon name="clock" :size="22" /><span>读取失败<strong>{{ errorCount.toLocaleString() }}</strong></span></div>
      </div>
      <div class="scan-state-notice">
        <AppIcon name="shield" :size="20" />
        <div><strong>{{ content.noticeTitle }}</strong><p>{{ content.noticeText }}</p></div>
      </div>
    </div>
  </section>
</template>
