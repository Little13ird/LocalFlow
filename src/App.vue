<script setup lang="ts">
import Sidebar from './components/Sidebar.vue'
import CommandPalette from './components/CommandPalette.vue'
import { useAppStore } from './stores/app'

const store = useAppStore()
</script>

<template>
  <div class="desktop-shell" :class="{ 'sidebar-collapsed': store.sidebarCollapsed }">
    <div class="window-drag"><span class="traffic red"/><span class="traffic amber"/><span class="traffic green"/></div>
    <Sidebar />
    <main class="workspace">
      <router-view v-slot="{ Component }"><transition name="page" mode="out-in"><component :is="Component" /></transition></router-view>
    </main>
    <CommandPalette v-if="store.commandOpen" />
  </div>
</template>
