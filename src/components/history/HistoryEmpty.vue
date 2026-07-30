<script setup lang="ts">
import AppIcon from '../AppIcon.vue'
</script>

<template>
  <div class="history-empty">
    <span class="history-empty-icon"><AppIcon name="clock" :size="29" /></span>
    <h2>暂无扫描记录</h2>
    <p>完成首次扫描后，扫描记录会显示在这里</p>
  </div>
</template>
