import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'
import './layout.css'
import './sidebar.css'
import './home.css'
import './styles/design-system.scss'
import { useSettingsStore } from './stores/settings'
import { useScanStore } from './stores/scan'

const pinia = createPinia()
const application = createApp(App).use(pinia).use(router)
const settingsStore = useSettingsStore(pinia)
const scanStore = useScanStore(pinia)

scanStore.initialize()
const disposeScanProgress = () => scanStore.disposeScanProgressListener()
window.addEventListener('beforeunload', disposeScanProgress, { once: true })

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener('beforeunload', disposeScanProgress)
    disposeScanProgress()
  })
}

void settingsStore.initialize()
  .catch(() => undefined)
  .finally(() => application.mount('#app'))
