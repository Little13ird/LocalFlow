<script setup lang="ts">import AppIcon from './AppIcon.vue';defineEmits<{start:[]}>();
</script>
<template>
  <article class="ai-widget">
    <div class="ai-glow one"/><div class="ai-glow two"/>
    <div class="ai-widget-content">
      <div class="ai-identity"><div class="robot-avatar"><AppIcon name="message" :size="25"/><span><AppIcon name="sparkles" :size="11"/></span></div><div><span class="online"><i/>ONLINE</span><h2>LocalFlow AI</h2></div></div>
      <p class="ai-intro">我可以帮助你：</p>
      <ul><li><AppIcon name="check" :size="14"/>整理文件</li><li><AppIcon name="check" :size="14"/>查找重复文件</li><li><AppIcon name="check" :size="14"/>分析磁盘空间</li></ul>
      <button class="ai-start" @click="$emit('start')"><span>开始对话</span><AppIcon name="arrow" :size="17"/></button>
    </div>
    <div class="ai-orbit"><div class="orbit-core"><AppIcon name="sparkles" :size="30"/></div><i/><i/><i/></div>
  </article>
</template>
