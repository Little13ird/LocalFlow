<script setup lang="ts">
import AppIcon from './AppIcon.vue'
</script>

<template>
  <div class="recent-scan-empty">
    <span class="recent-scan-icon">
      <AppIcon name="folder" :size="60"/>
      <i><AppIcon name="clock" :size="24"/></i>
    </span>
    <h3>暂未有扫描记录</h3>
    <p>完成首次扫描后，结果会显示在这里</p>
  </div>
</template>
