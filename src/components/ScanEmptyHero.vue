<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import ScanFolderIllustration from './ScanFolderIllustration.vue'

withDefaults(defineProps<{
  disabled?: boolean
}>(), {
  disabled: false
})

defineEmits<{
  select: []
}>()

const capabilities = [
  { icon: 'pie', label: '空间占用概览' },
  { icon: 'scan', label: '文件类型分布' },
  { icon: 'bars', label: '大文件排行' }
]
</script>

<template>
  <section class="scan-empty-hero">
    <div class="scan-empty-copy">
      <h2>选择文件夹，快速了解空间占用</h2>
      <p>分析文件数量、类型分布和大文件，快速找到占用空间的内容。</p>

      <ul class="scan-feature-tags" aria-label="扫描能力">
        <li v-for="item in capabilities" :key="item.label">
          <AppIcon :name="item.icon" :size="18"/>
          <span>{{ item.label }}</span>
        </li>
      </ul>

      <button
        class="scan-select-button"
        type="button"
        :disabled="disabled"
        @click="$emit('select')"
      >
        <AppIcon name="folder" :size="20"/>
        选择文件夹
      </button>
      <small>扫描过程中可随时停止</small>
    </div>

    <div class="scan-empty-visual" aria-hidden="true">
      <ScanFolderIllustration />
    </div>
  </section>
</template>
