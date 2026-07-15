<script setup lang="ts">
import { useRoute } from 'vue-router'
import AppIcon from './AppIcon.vue'
import { useAppStore } from '../stores/app'

const route = useRoute()
const store = useAppStore()
const menuItems = [
  { icon: 'home', label: '首页', to: '/' },
  { icon: 'folder', label: '文件管理', to: '/files' },
  { icon: 'wand', label: '智能扫描', to: '/organize' },
  { icon: 'message', label: 'AI 助手', to: '/assistant' },
  { icon: 'settings', label: '设置', to: '/settings' },
]
</script>

<template>
  <aside class="sidebar" :class="{ 'is-collapsed': store.sidebarCollapsed }">
    <div class="sidebar-brand">
      <div class="brand-mark"><AppIcon name="sparkles" :size="18" /></div>
      <div class="brand-copy"><strong>LocalFlow</strong><span>AI File Assistant</span></div>
      <button class="sidebar-toggle" :title="store.sidebarCollapsed ? '展开侧栏' : '收起侧栏'" @click="store.toggleSidebar"><AppIcon name="sidebar" :size="17" /></button>
    </div>
    <nav class="sidebar-nav" aria-label="主导航">
      <router-link v-for="item in menuItems" :key="item.to" :to="item.to" :title="store.sidebarCollapsed ? item.label : undefined" :class="{ active: route.path === item.to }">
        <span class="nav-icon"><AppIcon :name="item.icon" :size="18" /></span><span class="nav-text">{{ item.label }}</span><span class="active-indicator" />
      </router-link>
    </nav>
    <div class="sidebar-user">
      <div class="user-avatar">周</div><div class="user-copy"><strong>周予安</strong><span>LocalFlow v1.0.0</span></div>
      <button class="user-more" title="账户菜单"><AppIcon name="more" :size="17" /></button>
    </div>
  </aside>
</template>
