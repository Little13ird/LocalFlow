<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import SettingsSection from '../components/settings/SettingsSection.vue'
import { useAppStore } from '../stores/app'
import { useHistoryStore } from '../stores/history'
import { useSettingsStore } from '../stores/settings'
import type { AppSettings } from '../../shared/settings'

interface SettingsDraft {
  largeFileThresholdBytes: number
  maximumFileCount: string
  skipSymbolicLinks: boolean
  skipHiddenFiles: boolean
  historyLimit: AppSettings['historyLimit']
  scanNotification: boolean
  theme: string
  reduceMotion: boolean
}

const unsupportedDefaults = {
  maximumFileCount: '20 条',
  skipSymbolicLinks: true,
  skipHiddenFiles: false,
  scanNotification: true,
  theme: '跟随系统'
}

const appStore = useAppStore()
const historyStore = useHistoryStore()
const settingsStore = useSettingsStore()
const settings = reactive<SettingsDraft>({
  largeFileThresholdBytes: 500 * 1024 * 1024,
  historyLimit: 10,
  reduceMotion: false,
  ...unsupportedDefaults
})
const lastSaved = ref('')
const electronVersion = ref('读取中')
const appVersion = ref('读取中')
const platform = ref('读取中')
const dataPath = ref('')
const pageReady = ref(false)
const clearingHistory = ref(false)

const hasUnsavedChanges = computed(() => JSON.stringify(settings) !== lastSaved.value)
const controlsDisabled = computed(() => (
  !pageReady.value || settingsStore.loading || settingsStore.saving
))
const platformLabel = computed(() => {
  const labels: Record<string, string> = {
    win32: 'Windows',
    darwin: 'macOS',
    linux: 'Linux'
  }
  return labels[platform.value] ?? platform.value
})

const applySettings = (values: AppSettings) => {
  settings.largeFileThresholdBytes = values.largeFileThresholdBytes
  settings.historyLimit = values.historyLimit
  settings.reduceMotion = values.reduceMotion
  Object.assign(settings, unsupportedDefaults)
  lastSaved.value = JSON.stringify(settings)
}

const loadSettings = async () => {
  pageReady.value = false
  try {
    await settingsStore.initialize(true)
    applySettings(settingsStore.values)
    pageReady.value = true
  } catch {
    appStore.notify('设置加载失败，请重试')
  }
}

const restoreDefaults = async () => {
  if (!window.confirm('恢复默认设置？扫描偏好和历史保留设置将恢复为默认值。')) return
  try {
    const values = await settingsStore.reset()
    applySettings(values)
    await historyStore.refreshHistory().catch(() => undefined)
    appStore.notify('已恢复默认设置')
  } catch {
    appStore.notify('恢复默认设置失败')
  }
}

const saveSettings = async () => {
  if (!hasUnsavedChanges.value || controlsDisabled.value) return
  const patch: Partial<AppSettings> = {
    largeFileThresholdBytes: settings.largeFileThresholdBytes,
    historyLimit: settings.historyLimit,
    reduceMotion: settings.reduceMotion
  }
  if (window.location.protocol !== 'file:') {
    console.info('[Settings:UI] save request', Object.keys(patch))
  }
  try {
    const values = await settingsStore.update(patch)
    applySettings(values)
    await historyStore.refreshHistory().catch(() => undefined)
    appStore.notify('设置已保存')
  } catch {
    appStore.notify('设置保存失败，请重试')
  }
}

const clearHistory = async () => {
  if (!window.confirm('清空全部任务历史？所有扫描记录将从 LocalFlow 中删除，但不会删除电脑中的任何真实文件。')) return
  clearingHistory.value = true
  try {
    await historyStore.clearHistory()
    appStore.notify('任务历史已清空')
  } catch {
    appStore.notify('清空历史失败，请重试')
  } finally {
    clearingHistory.value = false
  }
}

const copyDataPath = async () => {
  if (!dataPath.value) return
  try {
    await navigator.clipboard.writeText(dataPath.value)
    appStore.notify('数据保存位置已复制')
  } catch {
    appStore.notify('复制失败，请重试')
  }
}

onMounted(async () => {
  await loadSettings()

  try {
    const systemInfo = await window.electronAPI.getSystemInfo()
    electronVersion.value = systemInfo.electronVersion
    appVersion.value = systemInfo.appVersion
    platform.value = systemInfo.platform
    dataPath.value = systemInfo.userPath
  } catch {
    electronVersion.value = '暂不可用'
    appVersion.value = '暂不可用'
    platform.value = '暂不可用'
    appStore.notify('应用信息读取失败')
  }
})
</script>

<template>
  <div class="scan-page settings-page" :aria-busy="settingsStore.loading">
    <header class="scan-page-header settings-page-header">
      <div>
        <h1>设置</h1>
        <p>管理扫描规则、历史记录和应用偏好</p>
      </div>
      <div class="settings-page-header-actions">
        <button
          class="settings-action-button"
          type="button"
          :disabled="controlsDisabled"
          @click="restoreDefaults"
        >
          <AppIcon name="clock" :size="17" />
          恢复默认设置
        </button>
        <button
          class="settings-action-button is-primary"
          type="button"
          :disabled="controlsDisabled || !hasUnsavedChanges"
          @click="saveSettings"
        >
          <AppIcon name="file" :size="17" />
          保存更改
          <span v-if="hasUnsavedChanges" class="settings-unsaved-dot" aria-label="有未保存的更改" />
        </button>
      </div>
    </header>

    <div v-if="settingsStore.error && !pageReady" class="settings-load-error" role="alert">
      <strong>设置加载失败</strong>
      <span>暂时无法读取应用设置，请重试。</span>
      <button type="button" @click="loadSettings">重新加载</button>
    </div>

    <div v-else class="settings-grid">
      <div class="settings-column">
        <SettingsSection
          class="settings-scan-card"
          title="扫描设置"
          description="设置 LocalFlow 扫描文件夹时使用的默认规则。"
          icon="scan"
        >
          <div class="settings-list">
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>大文件判断标准</strong>
                <span>扫描结果中，超过该大小的文件将被标记为大文件。</span>
              </span>
              <select
                v-model="settings.largeFileThresholdBytes"
                class="settings-select"
                :disabled="controlsDisabled"
              >
                <option :value="100 * 1024 * 1024">100 MB</option>
                <option :value="500 * 1024 * 1024">500 MB</option>
                <option :value="1024 * 1024 * 1024">1 GB</option>
              </select>
            </label>
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>最大文件展示数量</strong>
                <span>扫描完成后显示体积最大的文件数量。</span>
              </span>
              <select
                v-model="settings.maximumFileCount"
                class="settings-select"
                disabled
                title="大文件排行尚未接入"
              >
                <option>10 条</option>
                <option>20 条</option>
                <option>50 条</option>
              </select>
            </label>
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>跳过符号链接</strong>
                <span>避免扫描链接目录时出现重复路径或循环扫描。</span>
              </span>
              <input
                v-model="settings.skipSymbolicLinks"
                class="settings-switch"
                type="checkbox"
                disabled
                title="扫描服务暂不支持符号链接配置"
                aria-label="跳过符号链接"
              >
            </label>
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>跳过隐藏文件</strong>
                <span>开启后，不统计系统或应用设置为隐藏的文件。</span>
              </span>
              <input
                v-model="settings.skipHiddenFiles"
                class="settings-switch"
                type="checkbox"
                disabled
                title="扫描服务暂不支持隐藏文件配置"
                aria-label="跳过隐藏文件"
              >
            </label>
          </div>
          <div class="settings-info-note">
            <AppIcon name="shield" :size="17" />
            跳过符号链接可以减少重复扫描和路径循环风险。
          </div>
        </SettingsSection>

        <SettingsSection
          title="历史记录"
          description="管理扫描结果在本地保存的数量。"
          icon="clock"
        >
          <div class="settings-list">
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>保留历史记录</strong>
                <span>超过数量限制后，将自动删除最早的扫描记录。</span>
              </span>
              <select
                v-model="settings.historyLimit"
                class="settings-select"
                :disabled="controlsDisabled"
              >
                <option :value="5">5 条</option>
                <option :value="10">10 条</option>
                <option :value="20">20 条</option>
              </select>
            </label>
            <div class="settings-row">
              <span class="settings-row-copy">
                <strong>清空扫描历史</strong>
                <span>当前尚未接入历史记录删除接口，不会删除电脑中的真实文件。</span>
              </span>
              <button
                class="settings-danger-button"
                type="button"
                :disabled="controlsDisabled || clearingHistory"
                @click="clearHistory"
              >
                清空历史
              </button>
            </div>
          </div>
        </SettingsSection>
      </div>

      <div class="settings-column">
        <SettingsSection class="settings-notification-card" title="通知与外观" icon="bell">
          <div class="settings-list">
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>扫描完成通知</strong>
                <span>扫描完成或失败时显示系统通知。</span>
              </span>
              <input
                v-model="settings.scanNotification"
                class="settings-switch"
                type="checkbox"
                disabled
                title="系统通知尚未接入"
                aria-label="扫描完成通知"
              >
            </label>
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>界面主题</strong>
                <span>设置 LocalFlow 的界面显示模式。</span>
              </span>
              <select
                v-model="settings.theme"
                class="settings-select"
                disabled
                title="当前仅提供浅色主题"
              >
                <option>跟随系统</option>
                <option>浅色</option>
              </select>
            </label>
            <label class="settings-row">
              <span class="settings-row-copy">
                <strong>减少动态效果</strong>
                <span>减少扫描动画和页面过渡效果。</span>
              </span>
              <input
                v-model="settings.reduceMotion"
                class="settings-switch"
                type="checkbox"
                :disabled="controlsDisabled"
                aria-label="减少动态效果"
              >
            </label>
          </div>
        </SettingsSection>

        <SettingsSection class="settings-privacy-card" title="本地与隐私" icon="shield" tone="success">
          <div class="settings-privacy-box">
            <div class="settings-privacy-title">
              <span><AppIcon name="shield" :size="20" /></span>
              <div>
                <strong>所有文件扫描均在本地完成</strong>
                <p>LocalFlow 不会上传文件内容、文件名称、文件路径或扫描结果。</p>
              </div>
            </div>
            <ul class="settings-privacy-list">
              <li><AppIcon name="check" :size="15" />文件内容不上传</li>
              <li><AppIcon name="check" :size="15" />扫描结果仅保存在本机</li>
              <li><AppIcon name="check" :size="15" />无需账号或网络连接</li>
            </ul>
          </div>
          <span class="settings-path-label">数据保存位置</span>
          <div class="settings-path">
            <span :title="dataPath">{{ dataPath || '暂不可用' }}</span>
            <button
              class="settings-copy-button"
              type="button"
              :disabled="!dataPath"
              title="复制数据保存位置"
              @click="copyDataPath"
            >
              <AppIcon name="copy" :size="17" />
            </button>
          </div>
        </SettingsSection>

        <SettingsSection class="settings-about-card" title="关于 LocalFlow" icon="sparkles">
          <div class="settings-about">
            <div class="settings-product">
              <span class="settings-product-mark">
                <AppIcon name="scan" :size="23" />
              </span>
              <div>
                <strong>LocalFlow</strong>
                <span>本地文件扫描与空间分析工具</span>
              </div>
            </div>
            <dl class="settings-version-list">
              <dt>Electron 版本</dt>
              <dd>{{ electronVersion }}</dd>
              <dt>应用版本</dt>
              <dd>{{ appVersion }}</dd>
              <dt>运行平台</dt>
              <dd>{{ platformLabel }}</dd>
            </dl>
          </div>
        </SettingsSection>
      </div>
    </div>
  </div>
</template>

<style src="../components/settings/settings.css"></style>
