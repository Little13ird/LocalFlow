<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import type { SystemInfo } from '../../shared/types'

const system = ref<SystemInfo>({ platform: 'win32', electronVersion: '30.x', userPath: 'C:/Users/LocalFlow/AppData' })
const loading = ref(true)
const platformName = computed(() => ({ win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[system.value.platform] || system.value.platform))

onMounted(async () => {
  try {
    if (window.electronAPI) system.value = await window.electronAPI.getSystemInfo()
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <article class="system-card">
    <div class="system-card-head"><div class="system-card-icon"><AppIcon name="grid" :size="19"/></div><div><h2>系统环境</h2><p>当前设备运行状态</p></div><span :class="{ loading }"><i/>{{ loading ? '读取中' : '运行正常' }}</span></div>
    <div class="system-primary"><small>操作系统</small><strong>{{ platformName }}</strong><span>64-bit Desktop</span></div>
    <div class="system-details">
      <div><span class="detail-icon"><AppIcon name="sparkles" :size="15"/></span><p><small>Electron 版本</small><strong>Electron {{ system.electronVersion }}</strong></p></div>
      <div><span class="detail-icon"><AppIcon name="folder" :size="15"/></span><p><small>应用数据目录</small><strong class="path-value" :title="system.userPath">{{ system.userPath }}</strong></p></div>
    </div>
  </article>
</template>
