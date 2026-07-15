<script setup lang="ts">
import { ref } from 'vue';

const systemInfo = ref<any>(null);
const startScan = async () => {
  systemInfo.value = await window.electronAPI.getSystemInfo()
  console.log('System Info:', systemInfo.value)
}
</script>


<template>

<div class="app">
    <n-button @click="startScan">Start Scan</n-button>
    {{ systemInfo }}
</div>


</template>


<style scoped>


h1{

font-size:48px;

}


button{

margin-top:30px;

padding:12px 40px;

border-radius:12px;

border:none;

background:#5865f2;

color:white;

cursor:pointer;

}

</style>