<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  name: string
  price: string
}>()

const emit = defineEmits<{
  close: []
  add: [options: string[], instructions: string]
}>()

const options = ref<string[]>([])
const instructions = ref('')

watch(() => props.name, () => {
  options.value = []
  instructions.value = ''
})
</script>

<template>
  <Transition name="glass-pop">
    <aside class="detail-panel" :aria-label="name">
      <button class="close-detail" @click="$emit('close')" aria-label="Close dish details">×</button>
      <div class="detail-copy">
        <fieldset>
          <legend>Personalize</legend>
          <label v-for="option in ['Signature pairing', 'Extra sauce', 'No garnish']" :key="option">
            <input v-model="options" type="checkbox" :value="option" />
            <span>{{ option }}</span>
            <small v-if="option === 'Signature pairing'">+85 TRY</small>
          </label>
        </fieldset>
        <textarea v-model="instructions" placeholder="Special instructions..." />
        <button class="add-button" @click="emit('add', options, instructions)">
          <span>Add to cart</span>
          <strong class="price-value">{{ price }}</strong>
        </button>
      </div>
    </aside>
  </Transition>
</template>
