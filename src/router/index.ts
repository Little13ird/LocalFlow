import { createRouter, createWebHashHistory } from 'vue-router'

export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: () => import('../views/Home.vue') },
    { path: '/files', component: () => import('../views/Files.vue') },
    { path: '/organize', component: () => import('../views/Organize.vue') },
    { path: '/duplicates', component: () => import('../views/Duplicates.vue') },
    { path: '/assistant', component: () => import('../views/Assistant.vue') },
    { path: '/activity', component: () => import('../views/Activity.vue') },
    {
      path: '/activity/:taskId',
      name: 'history-detail',
      component: () => import('../views/HistoryDetail.vue')
    },
    { path: '/settings', component: () => import('../views/Settings.vue') },
  ],
})
