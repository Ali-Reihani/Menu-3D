<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { UniverseEngine } from '@/scenes/UniverseEngine'
import type { CartItem, LanguageCode, MenuItem } from '@/types/menu'

const emit = defineEmits<{
  category: [id: string]
  item: [id: string]
  cart: []
  fallback: []
  restored: []
}>()

const props = defineProps<{
  categoryId: string
  language: LanguageCode
  selectedPrice: string
  selectedItem: MenuItem | null
  cartOpen: boolean
  menuItems: MenuItem[]
  cartItems: CartItem[]
}>()

const host = ref<HTMLElement>()
let engine: UniverseEngine | undefined
const fallback = ref(false)
const loading = ref(true)
let loadingStartedAt = 0
let readyTimer: ReturnType<typeof setTimeout> | undefined

const loadingCopy = computed(() => ({
  en: { title: 'Preparing your table', detail: 'Loading the restaurant scene' },
  tr: { title: 'Masanız hazırlanıyor', detail: 'Restoran sahnesi yükleniyor' },
  fa: { title: 'میز شما آماده می‌شود', detail: 'فضای رستوران در حال بارگذاری است' },
  ar: { title: 'يتم تجهيز طاولتك', detail: 'جارٍ تحميل مشهد المطعم' },
}[props.language]))

function showScene() {
  const delay = Math.max(0, 500 - (Date.now() - loadingStartedAt))
  if (readyTimer) clearTimeout(readyTimer)
  readyTimer = setTimeout(() => {
    loading.value = false
    readyTimer = undefined
  }, delay)
}

onMounted(() => {
  if (!host.value) return
  loadingStartedAt = Date.now()
  try {
    engine = new UniverseEngine(host.value, {
      onCategory: (id) => emit('category', id),
      onItem: (id) => emit('item', id),
      onCart: () => emit('cart'),
      onReady: showScene,
      onContextLost: () => {
        loading.value = false
        fallback.value = true
        emit('fallback')
      },
      onContextRestored: () => {
        fallback.value = false
        loading.value = true
        loadingStartedAt = Date.now()
        emit('restored')
      },
    }, props.menuItems)
    engine.setCategory(props.categoryId)
    engine.setSelectedItem(props.selectedItem, props.language, props.selectedPrice)
    engine.setCartItems(props.cartItems)
  } catch (error) {
    console.error('Unable to initialize the 3D dining scene; switching to 2D menu controls.', error)
    loading.value = false
    fallback.value = true
    emit('fallback')
  }
})

onBeforeUnmount(() => {
  if (readyTimer) clearTimeout(readyTimer)
  engine?.dispose()
})

watch(() => props.categoryId, (id) => {
  engine?.setCategory(id)
})

watch(() => [props.selectedItem, props.language, props.selectedPrice] as const, ([item, language, price]) => engine?.setSelectedItem(item, language, price))

watch(() => props.cartOpen, (open) => engine?.setCartOpen(open))

watch(() => props.cartItems, (items) => engine?.setCartItems(items), { immediate: true, deep: true })
</script>

<template>
  <div ref="host" class="universe-canvas" aria-label="Interactive SIAWAIS 3D dining universe">
    <div v-if="loading && !fallback" class="scene-loading" role="status" aria-live="polite">
      <div class="scene-loading-content">
        <img src="/sia-wais-logo.png" alt="" />
        <span class="scene-loading-ring" aria-hidden="true"></span>
        <strong>{{ loadingCopy.title }}</strong>
        <small>{{ loadingCopy.detail }}</small>
      </div>
    </div>
    <div v-else-if="fallback" class="webgl-fallback">
      <span>2D DINING VIEW</span>
      <p>Use the category navigation to explore the menu.</p>
    </div>
  </div>
</template>
