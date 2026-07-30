<script setup lang="ts">
import Sidebar from './components/Sidebar.vue'
import CommandPalette from './components/CommandPalette.vue'
import { useAppStore } from './stores/app'
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const store = useAppStore()
const route = useRoute()
const usesScanWorkspace = computed(() => (
  ['/', '/activity', '/settings'].includes(route.path)
  || route.path.startsWith('/activity/')
))
</script>

<template>
  <div
    class="desktop-shell"
    :class="{
      'sidebar-collapsed': store.sidebarCollapsed && !usesScanWorkspace,
      'scan-home-shell': usesScanWorkspace
    }"
  >
    <div class="window-drag"><span class="traffic red"/><span class="traffic amber"/><span class="traffic green"/></div>
    <Sidebar :variant="usesScanWorkspace ? 'scan-home' : 'default'" />
    <main class="workspace">
      <router-view v-slot="{ Component }"><transition name="page" mode="out-in"><component :is="Component" /></transition></router-view>
    </main>
    <CommandPalette v-if="store.commandOpen" />
    <transition name="toast">
      <div v-if="store.toast" class="toast" role="status" aria-live="polite">
        {{ store.toast }}
      </div>
    </transition>
  </div>
</template>
