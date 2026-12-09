import { computed, ComputedRef, ref } from 'vue'
import { Locale } from '../types/pos'
import { es, TranslationSchema } from './es'
import { en } from './en'

const STORAGE_KEY = 'grifo_pos_locale'
const saved = localStorage.getItem(STORAGE_KEY)
const currentLocale = ref<Locale>(saved === 'en' ? 'en' : 'es')

const dictionaries: Record<Locale, TranslationSchema> = { es, en }

export function useI18n(): {
  locale: typeof currentLocale
  t: ComputedRef<TranslationSchema>
  setLocale: (lang: Locale) => void
} {
  const t = computed(() => dictionaries[currentLocale.value])

  const setLocale = (lang: Locale): void => {
    currentLocale.value = lang
    localStorage.setItem(STORAGE_KEY, lang)
  }

  return { locale: currentLocale, t, setLocale }
}
