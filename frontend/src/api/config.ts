import { apiFetch } from './client'

export type LanguageConfig = {
  code: string
  label: string
  active: boolean
}

export function getLanguages() {
  return apiFetch<LanguageConfig[]>('/api/config/languages')
}
