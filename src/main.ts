import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'
import './layout.css'
import './sidebar.css'
import './home.css'
import './styles/design-system.scss'

createApp(App).use(createPinia()).use(router).mount('#app')
