<script setup lang="ts">
import AppIcon from '../AppIcon.vue'

withDefaults(defineProps<{
  title: string
  description?: string
  icon: string
  tone?: 'primary' | 'success'
}>(), {
  description: '',
  tone: 'primary'
})
</script>

<template>
  <section class="settings-card">
    <header class="settings-card-header">
      <span :class="['settings-card-icon', `is-${tone}`]">
        <AppIcon :name="icon" :size="21" />
      </span>
      <div>
        <h2>{{ title }}</h2>
        <p v-if="description">{{ description }}</p>
      </div>
    </header>
    <div class="settings-card-content">
      <slot />
    </div>
  </section>
</template>
