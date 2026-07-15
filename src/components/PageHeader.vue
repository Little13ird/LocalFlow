<script setup lang="ts">import AppIcon from './AppIcon.vue'; defineProps<{title:string; subtitle:string; action?:string}>(); defineEmits(['action']);
</script>
<template><header class="page-header"><div><h1>{{title}}</h1><p>{{subtitle}}</p></div><div class="header-actions"><button class="icon-button"><AppIcon name="bell" :size="18"/></button><button v-if="action" class="primary-button" @click="$emit('action')"><AppIcon name="plus" :size="16"/>{{action}}</button></div></header></template>
