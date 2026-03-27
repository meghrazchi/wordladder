import { apiFetch } from './client'
import type { CEFRLevel } from './vocabulary'

export type LanguageConfig = {
  code: string
  label: string
  active: boolean
}

export type FeaturedSet = {
  id: string
  name: string
  slug: string
  languageCode: string
  levelHint?: CEFRLevel | null
  description?: string | null
  itemCount: number
}

export type StudyConfig = {
  enabledLevels: CEFRLevel[]
  guestLevel: CEFRLevel
  guestDailyNewWords: number
  defaultDailyNewWords: number
  maxDailyNewWords: number
  defaultDailyReviewLimit: number
  maxDailyReviewLimit: number
  retryDelayMinutes: number
  passCadenceDays: number[]
  featuredSetIds: string[]
  featuredSets: FeaturedSet[]
}

export function getLanguages() {
  return apiFetch<LanguageConfig[]>('/api/config/languages')
}

export function getStudyConfig() {
  return apiFetch<StudyConfig>('/api/config/study')
}
