<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{
  icon: string
  title: string
  description: string
}>()
</script>

<template>
  <article class="scan-suggestion-card">
    <span class="scan-suggestion-icon">
      <AppIcon :name="icon" :size="40"/>
    </span>
    <div>
      <h3>{{ title }}</h3>
      <p>{{ description }}</p>
    </div>
  </article>
</template>
