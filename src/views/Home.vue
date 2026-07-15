<script setup lang="ts">
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import SystemCard from '../components/SystemCard.vue'
import AIWidget from '../components/AIWidget.vue'
import { useAppStore } from '../stores/app'

const router = useRouter()
const store = useAppStore()

const actions = [
  { icon: 'search', tone: 'violet', title: '开始扫描', description: '扫描电脑垃圾文件', meta: '快速扫描', run: () => store.startScan() },
  { icon: 'wand', tone: 'rose', title: 'AI 整理', description: 'AI 自动整理文件', meta: '智能分类', run: () => router.push('/organize') },
  { icon: 'grid', tone: 'mint', title: '磁盘分析', description: '分析存储空间', meta: '空间洞察', run: () => store.notify('正在准备磁盘空间分析') },
]
</script>

<template>
  <div class="page home-page">
    <header class="home-welcome">
      <div><span class="welcome-label">YOUR SMART WORKSPACE</span><h1>Good Afternoon <span>👋</span></h1><p>让你的文件管理更智能</p></div>
      <button class="home-command" @click="store.commandOpen = true"><AppIcon name="search" :size="16"/><span>搜索文件或询问 AI</span><kbd>⌘ K</kbd></button>
    </header>

    <section class="quick-section">
      <div class="home-section-title"><div><h2>快捷操作</h2><p>从这里开始管理你的数字空间</p></div></div>
      <div class="home-actions">
        <button v-for="action in actions" :key="action.title" class="action-card" @click="action.run">
          <span :class="['action-icon', action.tone]"><AppIcon :name="action.icon" :size="25"/></span>
          <span class="action-copy"><small>{{ action.meta }}</small><strong>{{ action.title }}</strong><em>{{ action.description }}</em></span>
          <span class="action-arrow"><AppIcon name="arrow" :size="16"/></span>
          <span v-if="action.title === '开始扫描' && store.scanning" class="scan-progress" :style="{ width: `${store.scanProgress}%` }"/>
        </button>
      </div>
    </section>

    <section class="home-main-grid">
      <AIWidget @start="router.push('/assistant')" />
      <SystemCard />
    </section>
    <transition name="toast"><div v-if="store.toast" class="toast"><AppIcon name="check"/>{{ store.toast }}</div></transition>
  </div>
</template>
