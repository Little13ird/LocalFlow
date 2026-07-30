<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from './AppIcon.vue'
import { useAppStore } from '../stores/app'

const props = withDefaults(defineProps<{
  variant?: 'default' | 'scan-home'
}>(), {
  variant: 'default'
})

const route = useRoute()
const store = useAppStore()
const defaultMenuItems = [
  { icon: 'home', label: '首页', to: '/' },
  { icon: 'folder', label: '文件管理', to: '/files' },
  { icon: 'wand', label: '智能扫描', to: '/organize' },
  { icon: 'message', label: 'AI 助手', to: '/assistant' },
  { icon: 'settings', label: '设置', to: '/settings' },
]
const scanMenuItems = [
  { icon: 'scan', label: '扫描', to: '/' },
  { icon: 'clock', label: '任务历史', to: '/activity' },
  { icon: 'settings', label: '设置', to: '/settings' },
]
const menuItems = computed(() => props.variant === 'scan-home' ? scanMenuItems : defaultMenuItems)
const isActive = (target: string) => (
  route.path === target || (target === '/activity' && route.path.startsWith('/activity/'))
)
</script>

<template>
  <aside
    class="sidebar"
    :class="{
      'is-collapsed': store.sidebarCollapsed && variant === 'default',
      'is-scan-home': variant === 'scan-home'
    }"
  >
    <div class="sidebar-brand">
      <div v-if="variant === 'scan-home'" class="scan-brand-mark" aria-hidden="true">
        <i/><i/><i/>
      </div>
      <div v-else class="brand-mark"><AppIcon name="sparkles" :size="18" /></div>
      <div class="brand-copy"><strong>LocalFlow</strong><span v-if="variant === 'default'">AI File Assistant</span></div>
      <button
        v-if="variant === 'default'"
        class="sidebar-toggle"
        :title="store.sidebarCollapsed ? '展开侧栏' : '收起侧栏'"
        @click="store.toggleSidebar"
      >
        <AppIcon name="sidebar" :size="17" />
      </button>
    </div>
    <nav class="sidebar-nav" aria-label="主导航">
      <router-link v-for="item in menuItems" :key="item.to" :to="item.to" :title="store.sidebarCollapsed ? item.label : undefined" :class="{ active: isActive(item.to) }">
        <span class="nav-icon"><AppIcon :name="item.icon" :size="18" /></span><span class="nav-text">{{ item.label }}</span><span class="active-indicator" />
      </router-link>
    </nav>
    <div v-if="variant === 'default'" class="sidebar-user">
      <div class="user-avatar">周</div><div class="user-copy"><strong>周予安</strong><span>LocalFlow v1.0.0</span></div>
      <button class="user-more" title="账户菜单"><AppIcon name="more" :size="17" /></button>
    </div>
    <div v-else class="sidebar-local">
      <p><AppIcon name="shield" :size="18"/><span>数据仅保存在本机</span></p>
      <small>v0.1.0</small>
    </div>
  </aside>
</template>
