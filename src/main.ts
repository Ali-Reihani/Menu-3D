import { createApp } from 'vue'
import { createPinia } from 'pinia'

import '@fontsource-variable/manrope'
import '@fontsource-variable/space-grotesk'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/latin-ext-400.css'
import '@fontsource/noto-sans-arabic/arabic-400.css'
import '@fontsource/noto-sans-arabic/arabic-500.css'
import '@fontsource/noto-naskh-arabic/arabic-400.css'

import App from './App.vue'
import router from './router'
import './styles.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
