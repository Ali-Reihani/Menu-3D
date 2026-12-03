<script setup lang="ts">
interface CategoryOption {
  id: string
  label: string
}

defineProps<{
  categories: CategoryOption[]
  activeCategory: string
  language: string
  currency: string
  cartCount: number
}>()

defineEmits<{
  brand: []
  category: [id: string]
  language: []
  currency: []
  cart: []
}>()
</script>

<template>
  <header class="topbar">
    <button class="brand-mark" @click="$emit('brand')" aria-label="Return to menu">
      <span class="brand-monogram"><img src="/sia-wais-logo.png" alt="SIAWAIS" /></span>
      <span>
        <strong>SIAWAIS</strong>
        <small>MENUVERSE EXPERIENCE</small>
      </span>
    </button>

    <nav class="category-nav" aria-label="Menu categories">
      <button
        v-for="category in categories"
        :key="category.id"
        :class="{ active: activeCategory === category.id }"
        :aria-current="activeCategory === category.id ? 'page' : undefined"
        @click="$emit('category', category.id)"
      >
        {{ category.label }}
      </button>
    </nav>

    <div class="top-actions">
      <button class="language-orb-trigger" @click="$emit('language')" aria-label="Open language selector">
        <span>{{ language.toUpperCase() }}</span>
      </button>
      <button class="currency-trigger" @click="$emit('currency')" aria-label="Change display currency">
        {{ currency }}
      </button>
      <button class="cart-trigger" @click="$emit('cart')" aria-label="Open shopping cart">
        <span>CART</span>
        <strong>{{ cartCount }}</strong>
      </button>
    </div>
  </header>
</template>
