export type LanguageCode = 'tr' | 'en' | 'fa' | 'ar'

export interface LocalizedText {
  tr: string
  en: string
  fa: string
  ar: string
}

export interface Category {
  id: string
  name: LocalizedText
  eyebrow: LocalizedText
  accent: string
}

export interface MenuItem {
  id: string
  categoryId: string
  name: LocalizedText
  description: LocalizedText
  price: number
  currency: string
  image: string
  modelUrl?: string
  ingredients: LocalizedText[]
  allergens: LocalizedText[]
  calories: number
  prepTime: number
  available: boolean
  featured?: boolean
}

export interface CartItem {
  key: string
  item: MenuItem
  quantity: number
  instructions: string
  options: string[]
  unitPrice: number
}
