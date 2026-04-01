import { ar } from './ar'
import { en } from './en'
import { de } from './de'
import { es } from './es'
import { fa } from './fa'
import { fr } from './fr'

export type SupportedLanguage = 'ar' | 'en' | 'de' | 'es' | 'fa' | 'fr'
export type TranslationKey = keyof typeof en
const PINNED_LANGUAGE_ORDER = ['de', 'en'] as const

const dictionaries: Record<SupportedLanguage, Record<TranslationKey, string>> = {
  ar,
  en,
  de,
  es,
  fa,
  fr,
}

export function sortLanguageOptions<T extends { code: string }>(languages: T[]): T[] {
  return [...languages].sort((left, right) => {
    const leftPinnedIndex = PINNED_LANGUAGE_ORDER.indexOf(
      left.code as (typeof PINNED_LANGUAGE_ORDER)[number],
    )
    const rightPinnedIndex = PINNED_LANGUAGE_ORDER.indexOf(
      right.code as (typeof PINNED_LANGUAGE_ORDER)[number],
    )
    const leftPriority = leftPinnedIndex === -1 ? Number.POSITIVE_INFINITY : leftPinnedIndex
    const rightPriority = rightPinnedIndex === -1 ? Number.POSITIVE_INFINITY : rightPinnedIndex

    if (leftPriority !== rightPriority) return leftPriority - rightPriority
    return left.code.localeCompare(right.code, 'en', { sensitivity: 'base' })
  })
}

export const LANG_OPTIONS: { code: SupportedLanguage; label: string }[] = sortLanguageOptions([
  { code: 'ar', label: 'العربية' },
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'fa', label: 'فارسی' },
  { code: 'fr', label: 'Français' },
])

export function t(lang: SupportedLanguage, key: TranslationKey): string {
  return dictionaries[lang]?.[key] ?? en[key]
}

export function getDirection(lang: SupportedLanguage): 'ltr' | 'rtl' {
  return lang === 'ar' || lang === 'fa' ? 'rtl' : 'ltr'
}
