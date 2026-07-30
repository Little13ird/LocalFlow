<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type {
  HistoryTaskDetail,
  HistoryTaskFilesPage
} from '../../shared/types'
import AppIcon from '../components/AppIcon.vue'
import HistoryDetailSummary from '../components/history/HistoryDetailSummary.vue'
import HistoryIncompleteResults from '../components/history/HistoryIncompleteResults.vue'
import HistorySuccessResults from '../components/history/HistorySuccessResults.vue'
import { useAppStore } from '../stores/app'
import { useScanStore } from '../stores/scan'

type LoadState = 'loading' | 'ready' | 'not-found' | 'error'

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const scanStore = useScanStore()
const state = ref<LoadState>('loading')
const detail = ref<HistoryTaskDetail | null>(null)
const errorMessage = ref('')
const fileLoading = ref(false)
const fileError = ref('')
const files = ref<HistoryTaskFilesPage>({
  items: [],
  total: 0,
  page: 1,
  pageSize: 5
})

const taskId = computed(() => typeof route.params.taskId === 'string' ? route.params.taskId : '')
const statusLabel = computed(() => detail.value ? ({
  success: '已完成',
  cancelled: '已取消',
  failed: '失败'
}[detail.value.status]) : '')
const notice = computed(() => detail.value ? ({
  success: '该页面展示任务扫描完成时保存的历史结果，文件当前状态可能已经发生变化。',
  cancelled: '该页面展示任务停止时保存的历史快照，文件当前状态可能已经发生变化。',
  failed: '该页面展示任务失败时保存的历史快照，文件当前状态可能已经发生变化。'
}[detail.value.status]) : '')

const loadFiles = async (page = 1) => {
  if (!detail.value || detail.value.status !== 'success') return
  fileLoading.value = true
  fileError.value = ''
  try {
    files.value = await window.electronAPI.getHistoryTaskFiles(detail.value.taskId, page, 5)
  } catch (error) {
    fileError.value = error instanceof Error ? error.message : '文件结果加载失败'
  } finally {
    fileLoading.value = false
  }
}

const loadDetail = async () => {
  const id = taskId.value
  if (!id || id.length > 200) {
    state.value = 'not-found'
    detail.value = null
    return
  }
  state.value = 'loading'
  errorMessage.value = ''
  try {
    const result = await window.electronAPI.getHistoryTaskDetail(id)
    if (!result) {
      state.value = 'not-found'
      detail.value = null
      return
    }
    detail.value = result
    state.value = 'ready'
    files.value = { items: [], total: 0, page: 1, pageSize: 5 }
    if (result.status === 'success') await loadFiles(1)
  } catch (error) {
    detail.value = null
    state.value = 'error'
    errorMessage.value = error instanceof Error ? error.message : '任务详情加载失败'
  }
}

const backToHistory = () => router.push('/activity')

const copyText = async (text: string, successMessage: string) => {
  try {
    await navigator.clipboard.writeText(text)
    appStore.notify(successMessage)
  } catch {
    appStore.notify('复制失败，请稍后重试')
  }
}

const copyError = () => {
  if (!detail.value) return
  const text = [
    detail.value.errorMessage,
    detail.value.errorCode ? `错误码：${detail.value.errorCode}` : '',
    detail.value.failedPath ? `失败路径：${detail.value.failedPath}` : ''
  ].filter(Boolean).join('\n')
  return copyText(text, '错误信息已复制')
}

const rescan = async () => {
  if (!detail.value) return
  const rootPath = detail.value.rootPath
  await router.push('/')
  scanStore.startPath(rootPath).catch(() => {
    appStore.notify(scanStore.errorMessage || '扫描失败，请稍后重试')
  })
}

const openRoot = async () => {
  if (!detail.value) return
  try {
    await window.electronAPI.openHistoryRoot(detail.value.taskId)
  } catch {
    appStore.notify('扫描目录当前无法打开')
  }
}

const showFile = async (filePath: string) => {
  if (!detail.value) return
  try {
    await window.electronAPI.showHistoryFile(detail.value.taskId, filePath)
  } catch {
    appStore.notify('文件当前无法在资源管理器中显示')
  }
}

watch(taskId, () => {
  void loadDetail()
}, { immediate: true })
</script>

<template>
  <div
    :class="[
      'scan-page',
      'history-detail-page',
      detail ? `is-${detail.status}` : ''
    ]"
  >
    <button class="detail-back" type="button" @click="backToHistory">
      <AppIcon name="arrowLeft" :size="18" />返回任务历史
    </button>

    <header class="detail-page-header">
      <div>
        <h1>任务详情</h1>
        <p>查看该任务扫描时保存的结果与状态信息</p>
      </div>
      <span
        v-if="detail"
        :class="['detail-status-pill', `is-${detail.status}`]"
      >
        <AppIcon
          :name="detail.status === 'success' ? 'check' : detail.status === 'failed' ? 'alert' : 'minusCircle'"
          :size="18"
        />
        {{ statusLabel }}
      </span>
    </header>

    <section v-if="state === 'loading'" class="detail-page-state" role="status">
      <span class="detail-loading-ring" />
      <strong>正在加载任务详情</strong>
      <p>请稍候…</p>
    </section>
    <section v-else-if="state === 'not-found'" class="detail-page-state">
      <span><AppIcon name="search" :size="28" /></span>
      <strong>未找到该任务</strong>
      <p>该记录可能已被清除，或任务 ID 无效。</p>
      <button type="button" @click="backToHistory">返回任务历史</button>
    </section>
    <section v-else-if="state === 'error'" class="detail-page-state is-error">
      <span><AppIcon name="alert" :size="28" /></span>
      <strong>任务详情加载失败</strong>
      <p>{{ errorMessage || '请稍后重试' }}</p>
      <button type="button" @click="loadDetail">重新加载</button>
    </section>

    <template v-else-if="detail">
      <HistoryDetailSummary
        :detail="detail"
        @copy-task-id="copyText(detail.taskId, '任务 ID 已复制')"
        @open-root="openRoot"
        @rescan="rescan"
      />

      <div class="detail-history-notice">
        <AppIcon name="info" :size="18" />{{ notice }}
      </div>

      <HistorySuccessResults
        v-if="detail.status === 'success'"
        :detail="detail"
        :files="files"
        :loading="fileLoading"
        :error="fileError"
        @page="loadFiles"
        @retry="loadFiles(files.page)"
        @show-file="showFile"
      />
      <HistoryIncompleteResults
        v-else
        :detail="detail"
        @copy-error="copyError"
      />
    </template>
  </div>
</template>

<style src="../components/history/history-detail.css"></style>
