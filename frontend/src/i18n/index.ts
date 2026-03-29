import { en } from './en'
import { de } from './de'
import { fa } from './fa'
import { fr } from './fr'

export type SupportedLanguage = 'en' | 'de' | 'fa' | 'fr'
export type TranslationKey = keyof typeof en

const dictionaries: Record<SupportedLanguage, Record<TranslationKey, string>> = {
  en,
  de,
  fa,
  fr,
}

export const LANG_OPTIONS: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fa', label: 'فارسی' },
  { code: 'fr', label: 'Français' },
]

export function t(lang: SupportedLanguage, key: TranslationKey): string {
  return dictionaries[lang]?.[key] ?? en[key]
}

export function getDirection(lang: SupportedLanguage): 'ltr' | 'rtl' {
  return lang === 'fa' ? 'rtl' : 'ltr'
}
