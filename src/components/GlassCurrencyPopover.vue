<script setup lang="ts">
defineProps<{
  currency: 'TRY' | 'EUR' | 'USD' | 'GBP' | 'IRR'
}>()

defineEmits<{
  close: []
  select: [currency: 'TRY' | 'EUR' | 'USD' | 'GBP' | 'IRR']
}>()

const options = [
  { code: 'TRY' as const, symbol: '₺', name: 'Turkish Lira' },
  { code: 'EUR' as const, symbol: '€', name: 'Euro' },
  { code: 'USD' as const, symbol: '$', name: 'US Dollar' },
  { code: 'GBP' as const, symbol: '£', name: 'Pound' },
  { code: 'IRR' as const, symbol: '﷼', name: 'Rial' },
]
</script>

<template>
  <Transition name="glass-pop">
    <section id="currency-selector" class="spatial-currency" role="dialog" aria-label="Display currency selector">
      <button class="spatial-close" @click="$emit('close')" aria-label="Close currency selector">×</button>
      <p>DISPLAY CURRENCY</p>
      <h2>Choose your viewing currency</h2>
      <div class="currency-wheel">
        <button
          v-for="option in options"
          :key="option.code"
          :class="{ selected: currency === option.code }"
          :aria-pressed="currency === option.code"
          @click="$emit('select', option.code)"
        >
          <span>{{ option.symbol }}</span>
          <strong>{{ option.code }}</strong>
          <small>{{ option.name }}</small>
        </button>
      </div>
      <small class="settlement-note">Display only — payment and settlement currency remains TRY.</small>
    </section>
  </Transition>
</template>
