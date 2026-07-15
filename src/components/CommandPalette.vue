<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'; import { useRouter } from 'vue-router'; import AppIcon from './AppIcon.vue'; import { useAppStore } from '../stores/app'
const store=useAppStore(), router=useRouter(), query=ref(''); const items=[['sparkles','询问 AI 助手','/assistant'],['folder','浏览所有文件','/files'],['wand','开始智能整理','/organize'],['copy','查找重复文件','/duplicates']]
const go=(to:string)=>{router.push(to);store.commandOpen=false}; const close=(e:KeyboardEvent)=>{if(e.key==='Escape')store.commandOpen=false}; onMounted(()=>window.addEventListener('keydown',close));onUnmounted(()=>window.removeEventListener('keydown',close))
</script>
<template><div class="command-overlay" @mousedown.self="store.commandOpen=false"><div class="command-panel"><div class="command-input"><AppIcon name="search"/><input v-model="query" autofocus placeholder="搜索文件、操作或询问 Luma…"/><kbd>ESC</kbd></div><div class="command-caption">快速操作</div><button v-for="item in items" :key="item[1]" class="command-item" @click="go(item[2])"><span><AppIcon :name="item[0]"/>{{item[1]}}</span><AppIcon name="arrow" :size="15"/></button></div></div></template>
