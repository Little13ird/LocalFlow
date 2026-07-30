<script setup lang="ts">
defineProps<{ name: string; size?: number }>()

const paths: Record<string, string> = {
  scan: 'M3 7a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v3M14.5 18.5 20 24M21 17a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  pie: 'M11 3a9 9 0 1 0 9 9h-9V3Zm4-1v6h6A9 9 0 0 0 15 2Z',
  bars: 'M5 20V12M12 20V5M19 20V9',
  home: 'M3 10.8 12 3l9 7.8V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  sparkles: 'm12 3-1.2 3.2a4 4 0 0 1-2.4 2.4L5 10l3.4 1.3a4 4 0 0 1 2.4 2.4L12 17l1.2-3.3a4 4 0 0 1 2.4-2.4L19 10l-3.4-1.4a4 4 0 0 1-2.4-2.4Zm7 13-.5 1.3a2 2 0 0 1-1.2 1.2L16 19l1.3.5a2 2 0 0 1 1.2 1.2L19 22l.5-1.3a2 2 0 0 1 1.2-1.2L22 19l-1.3-.5a2 2 0 0 1-1.2-1.2Z',
  copy: 'M8 8h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Zm8-4H5a2 2 0 0 0-2 2v9',
  message: 'M21 14a4 4 0 0 1-4 4H8l-5 3 1.5-5A7 7 0 0 1 3 12V8a5 5 0 0 1 5-5h9a4 4 0 0 1 4 4Z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-14v5l3 2',
  search: 'm21 21-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  settings: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.4-3.5a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a7 7 0 0 0-1.7-1L15 3.5h-4l-.3 2.6a7 7 0 0 0-1.7 1l-2.4-1-2 3.4 2.1 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 1.8 1l.3 2.6h4l.2-2.6a7 7 0 0 0 1.7-1l2.4 1 2-3.4-2.1-1.5a7 7 0 0 0 .1-1Z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  sidebar: 'M4 4h16v16H4Zm5 0v16',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4',
  plus: 'M12 5v14M5 12h14',
  arrow: 'm9 18 6-6-6-6',
  grid: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  file: 'M6 2h8l4 4v16H6Zm8 0v5h4',
  chevron: 'm9 18 6-6-6-6',
  wand: 'm15 4 5 5L8 21l-5-5Zm-2 2 5 5M6 3v3M3 6h3M19 16v5M16 19h5',
  trash: 'M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6',
  check: 'm5 12 4 4L19 6',
  send: 'm22 2-7 20-4-9-9-4Zm-11 11L22 2',
  x: 'M18 6 6 18M6 6l12 12',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z',
  moon: 'M20 15a8 8 0 0 1-11-11 9 9 0 1 0 11 11Z',
  arrowLeft: 'M19 12H5m6-6-6 6 6 6',
  info: 'M12 17v-5m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  alert: 'M12 8v5m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  minusCircle: 'M8 12h8m6 0a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  external: 'M14 3h7v7m0-7-9 9M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'
}
</script>

<template>
  <svg
    :width="size || 18"
    :height="size || 18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name] || paths.file" />
  </svg>
</template>
