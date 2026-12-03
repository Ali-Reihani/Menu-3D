<script setup lang="ts">
import type { LanguageCode } from '@/types/menu'

defineProps<{
  language: LanguageCode
}>()

defineEmits<{
  close: []
  select: [language: LanguageCode]
}>()

const options: Array<{ code: LanguageCode; native: string; short: string }> = [
  { code: 'en', native: 'English', short: 'EN' },
  { code: 'tr', native: 'Türkçe', short: 'TR' },
  { code: 'fa', native: 'فارسی', short: 'FA' },
  { code: 'ar', native: 'العربية', short: 'AR' },
]
</script>

<template>
  <Transition name="glass-pop">
    <section id="language-selector" class="spatial-language" role="dialog" aria-label="Language selector">
      <button class="spatial-close" @click="$emit('close')" aria-label="Close language selector">×</button>
      <div class="language-globe">
        <button
          v-for="option in options"
          :key="option.code"
          :class="{ selected: language === option.code }"
          :aria-pressed="language === option.code"
          @click="$emit('select', option.code)"
        >
          <span>{{ option.short }}</span>
          <strong>{{ option.native }}</strong>
        </button>
      </div>
    </section>
  </Transition>
</template>
