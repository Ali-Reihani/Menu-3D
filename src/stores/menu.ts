import { defineStore } from 'pinia'
import type { CartItem, MenuItem } from '@/types/menu'

export const useMenuStore = defineStore('menu', {
  state: () => ({
    cart: [] as CartItem[],
    language: 'en' as 'tr' | 'en' | 'fa' | 'ar',
    displayCurrency: 'TRY' as 'TRY' | 'EUR' | 'USD' | 'GBP' | 'IRR',
    introSeen: false,
    submitting: false,
  }),
  getters: {
    cartCount: (state) => state.cart.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: (state) => state.cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
  },
  actions: {
    addItem(item: MenuItem, options: string[] = [], instructions = '') {
      const key = `${item.id}-${options.join('|')}-${instructions}`
      const existing = this.cart.find((line) => line.key === key)
      if (existing) {
        existing.quantity += 1
      } else {
        this.cart.push({
          key,
          item,
          quantity: 1,
          instructions,
          options,
          unitPrice: item.price + (options.includes('Signature pairing') ? 85 : 0),
        })
      }
    },
    removeItem(key: string) {
      this.cart = this.cart.filter((line) => line.key !== key)
    },
    setQuantity(key: string, quantity: number) {
      const line = this.cart.find((entry) => entry.key === key)
      if (!line) return
      if (quantity <= 0) this.removeItem(key)
      else line.quantity = quantity
    },
  },
})
