<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import SpatialUniverse from '@/components/SpatialUniverse.vue'
import GlassHeader from '@/components/GlassHeader.vue'
import GlassProductPanel from '@/components/GlassProductPanel.vue'
import GlassLanguagePopover from '@/components/GlassLanguagePopover.vue'
import GlassCurrencyPopover from '@/components/GlassCurrencyPopover.vue'
import GlassCart from '@/components/GlassCart.vue'
import { categories, demoRestaurant, menuItems } from '@/data/demo'
import { useMenuStore } from '@/stores/menu'
import type { LocalizedText, MenuItem } from '@/types/menu'

const route = useRoute()
const store = useMenuStore()
const intro = ref(!store.introSeen)
const spatialFallback = ref(false)
const activeCategory = ref(categories[0]?.id ?? '')
const selectedItem = ref<MenuItem | null>(null)
const cartOpen = ref(false)
const confirmation = ref(false)
const languageOpen = ref(false)
const currencyOpen = ref(false)
const tableNumber = computed(() => String(route.query.table || demoRestaurant.tableNumber))
const confirmationCopy = computed(() => ({
  en: { eyebrow: 'ORDER RECEIVED', title: 'The kitchen has your order.', table: 'TABLE' },
  tr: { eyebrow: 'SİPARİŞ ALINDI', title: 'Siparişiniz mutfağa iletildi.', table: 'MASA' },
  fa: { eyebrow: 'سفارش دریافت شد', title: 'سفارش شما به آشپزخانه رسید.', table: 'میز' },
  ar: { eyebrow: 'تم استلام الطلب', title: 'وصل طلبك إلى المطبخ.', table: 'الطاولة' },
}[store.language]))

const currencyRates: Record<typeof store.displayCurrency, number> = {
  TRY: 1,
  EUR: 0.024,
  USD: 0.027,
  GBP: 0.021,
  IRR: 1150,
}

const text = (value: LocalizedText | undefined) => value?.[store.language] ?? ''

const visibleItems = computed(() =>
  menuItems.filter((item) => item.categoryId === activeCategory.value),
)

const activeCategoryData = computed(() =>
  categories.find((category) => category.id === activeCategory.value) ?? categories[0],
)

function start() {
  store.introSeen = true
  intro.value = false
}

function closeTransientUi() {
  languageOpen.value = false
  currencyOpen.value = false
  cartOpen.value = false
  selectedItem.value = null
}

function selectCategory(id: string) {
  activeCategory.value = id
  selectedItem.value = null
}

function selectItem(item: MenuItem) {
  selectedItem.value = item
}

function selectItemById(id: string) {
  const item = menuItems.find((entry) => entry.id === id)
  if (item) selectItem(item)
}

function addToCart(options: string[] = [], instructions = '') {
  if (!selectedItem.value) return
  store.addItem(selectedItem.value, options, instructions)
  cartOpen.value = true
}

async function submitOrder() {
  if (!store.cart.length || store.submitting) return
  store.submitting = true
  await new Promise((resolve) => setTimeout(resolve, 650))
  store.submitting = false
  confirmation.value = true
  store.cart = []
  setTimeout(() => {
    confirmation.value = false
    cartOpen.value = false
  }, 4000)
}

function formatPrice(price: number) {
  const displayValue = price * currencyRates[store.displayCurrency]
  return new Intl.NumberFormat(store.language === 'ar' ? 'ar-AE' : store.language === 'fa' ? 'fa-IR' : store.language === 'tr' ? 'tr-TR' : 'en-US', {
    style: 'currency',
    currency: store.displayCurrency,
    maximumFractionDigits: store.displayCurrency === 'IRR' ? 0 : 2,
  }).format(displayValue)
}
</script>

<template>
  <main class="customer-shell" :class="{ rtl: store.language === 'ar' || store.language === 'fa', 'fallback-mode': spatialFallback }" @keydown.esc="closeTransientUi">
    <SpatialUniverse
      :category-id="activeCategory"
      :language="store.language"
      :selected-price="selectedItem ? formatPrice(selectedItem.price) : ''"
      :selected-item="selectedItem"
      :cart-open="cartOpen"
      :menu-items="menuItems"
      :cart-items="store.cart"
      @category="selectCategory"
      @item="selectItemById"
      @cart="cartOpen = true"
      @fallback="spatialFallback = true"
      @restored="spatialFallback = false"
    />

    <GlassHeader
      :categories="categories.map((category) => ({ id: category.id, label: text(category.name) }))"
      :active-category="activeCategory"
      :language="store.language"
      :currency="store.displayCurrency"
      :cart-count="store.cartCount"
      @brand="selectedItem = null"
      @category="selectCategory"
      @language="languageOpen = true"
      @currency="currencyOpen = true"
      @cart="cartOpen = true"
    />

    <section v-if="!selectedItem && !cartOpen" class="spatial-zone-caption" aria-live="polite">
      <p>{{ text(activeCategoryData?.eyebrow) }}</p>
      <h1>{{ text(activeCategoryData?.name) }}</h1>
      <span v-if="!spatialFallback"></span>
    </section>

    <section v-if="spatialFallback && !selectedItem && !cartOpen" class="fallback-menu" aria-label="Menu items">
      <button
        v-for="(item, index) in visibleItems"
        :key="item.id"
        class="dish-card"
        :class="{ featured: item.featured }"
        :style="{ '--delay': `${index * 70}ms` }"
        :aria-label="text(item.name)"
        @click="selectItem(item)"
      >
        <span class="dish-image"><img :src="item.image" :alt="text(item.name)" /></span>
        <span class="dish-meta">
          <small>{{ String(index + 1).padStart(2, '0') }}</small>
          <strong>{{ text(item.name) }}</strong>
          <span class="price-value">{{ formatPrice(item.price) }}</span>
        </span>
      </button>
    </section>

    <GlassProductPanel
      v-if="selectedItem && !cartOpen"
      :name="text(selectedItem.name)"
      :price="formatPrice(selectedItem.price)"
      @close="selectedItem = null"
      @add="addToCart"
    />

    <GlassLanguagePopover
      v-if="languageOpen"
      :language="store.language"
      @close="languageOpen = false"
      @select="store.language = $event"
    />

    <GlassCurrencyPopover
      v-if="currencyOpen"
      :currency="store.displayCurrency"
      @close="currencyOpen = false"
      @select="store.displayCurrency = $event"
    />

    <GlassCart
      v-if="cartOpen"
      :lines="store.cart"
      :table-number="tableNumber"
      :subtotal="formatPrice(store.subtotal)"
      :submitting="store.submitting"
      :language="store.language"
      @close="cartOpen = false"
      @quantity="store.setQuantity"
      @remove="store.removeItem"
      @submit="submitOrder"
    />

    <Transition name="fade">
      <section v-if="intro" class="entrance">
        <div class="entrance-arch">
          <span class="entrance-monogram"><img src="/sia-wais-logo.png" alt="SIAWAIS" /></span>
          <p>SIAWAIS · TABLE {{ tableNumber }}</p>
          <h1>ENTER A NEW<br />DIMENSION<br />OF DINING.</h1>
          <div class="entrance-actions">
            <button class="start-button" @click="start">Start exploring</button>
            <button class="skip-button" @click="start">Skip intro</button>
          </div>
        </div>
      </section>
    </Transition>

    <Transition name="fade">
      <div v-if="confirmation" class="confirmation" role="status" aria-live="polite">
        <div class="confirmation-card">
          <span aria-hidden="true">✓</span>
          <p>{{ confirmationCopy.eyebrow }}</p>
          <h2>{{ confirmationCopy.title }}</h2>
          <small>{{ confirmationCopy.table }} {{ tableNumber || '—' }}</small>
        </div>
      </div>
    </Transition>
  </main>
</template>
