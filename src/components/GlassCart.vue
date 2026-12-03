<script setup lang="ts">
import type { CartItem, LanguageCode } from '@/types/menu'

defineProps<{
  lines: CartItem[]
  tableNumber: string
  subtotal: string
  submitting: boolean
  language: LanguageCode
}>()

defineEmits<{
  close: []
  quantity: [key: string, quantity: number]
  remove: [key: string]
  submit: []
  formatPrice: [price: number]
}>()
</script>

<template>
  <Transition name="glass-pop">
    <aside id="shopping-cart" class="cart-panel cart-chamber" role="dialog" aria-label="Shopping cart">
      <div class="cart-heading">
        <div>
          <p>YOUR TABLE</p>
          <h2>Spatial Cart · {{ tableNumber }}</h2>
        </div>
        <button @click="$emit('close')" aria-label="Close cart">×</button>
      </div>

      <div v-if="lines.length" class="cart-lines">
        <article v-for="line in lines" :key="line.key" class="cart-line">
          <div>
            <h3>{{ line.item.name[language] }}</h3>
            <p v-if="line.options.length">{{ line.options.join(' · ') }}</p>
            <p v-if="line.instructions">{{ line.instructions }}</p>
            <div class="quantity">
              <button @click="$emit('quantity', line.key, line.quantity - 1)" :aria-label="`Decrease ${line.item.name[language]} quantity`">−</button>
              <strong>{{ line.quantity }}</strong>
              <button @click="$emit('quantity', line.key, line.quantity + 1)" :aria-label="`Increase ${line.item.name[language]} quantity`">+</button>
            </div>
            <button class="remove-line" @click="$emit('remove', line.key)">Remove</button>
          </div>
        </article>
      </div>

      <div v-else class="empty-cart">
        <span>{{ tableNumber.padStart(2, '0') }}</span>
        <p>Your cart is waiting for a first selection.</p>
      </div>

      <div class="cart-total">
        <div><span>Subtotal</span><strong class="price-value">{{ subtotal }}</strong></div>
        <div><span>Service</span><strong>Included</strong></div>
        <div class="grand-total"><span>Total</span><strong class="price-value">{{ subtotal }}</strong></div>
        <button :disabled="!lines.length || submitting" @click="$emit('submit')">
          {{ submitting ? 'Confirming order...' : 'Submit order' }}
        </button>
      </div>
    </aside>
  </Transition>
</template>
