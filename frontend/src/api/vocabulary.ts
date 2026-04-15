import { apiFetch } from './client'

export type StudyStatus = 'NOT_STARTED' | 'DUE' | 'IN_REVIEW' | 'MASTERED' | 'PAUSED'
export type ReviewOutcome = 'PASS' | 'RETRY' | 'SKIP'
export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
export type PosTag =
  | 'NOUN'
  | 'VERB'
  | 'ADJ'
  | 'ADV'
  | 'PRON'
  | 'DET'
  | 'ADP'
  | 'CONJ'
  | 'INTJ'
  | 'NUM'
  | 'AUX'
  | 'PART'
  | 'PROPN'
  | 'OTHER'

export type VocabularyProgress = {
  status: StudyStatus
  lastSeenAt?: string
  nextReviewAt?: string
  reviewOutcome?: ReviewOutcome
  visits: number
}

export type VocabularyCard = {
  id: string
  rank: number
  word: string
  lemma: string
  pos: PosTag
  pronunciation?: string | null
  grammar?: string | null
  example?: string | null
  translation?: string | null
  level: CEFRLevel
  notes?: string | null
  languageCode: string
  progress?: VocabularyProgress
}

export type StudySchedule = {
  month: number
  day: number
  level: CEFRLevel
  total: number
  due: number
}

export type StudySettings = {
  preferredLevel: CEFRLevel
  dailyNewWords: number
  dailyReviewLimit: number
  weeklyReviewGoal: number
  notificationsEnabled: boolean
  userId?: string
}

export type DailyStudyResponse = {
  cards: VocabularyCard[]
  due: VocabularyCard[]
  schedule: StudySchedule
  settings?: StudySettings
  isGuest?: boolean
  registrationRequired?: boolean
  registrationReason?: string
  dailyLimit?: number
  returnedCount?: number
}

export type SemanticVocabularyItem = {
  id: string
  rank: number
  word: string
  lemma: string
  pos: PosTag
  pronunciation?: string | null
  grammar?: string | null
  example?: string | null
  translation?: string | null
  level: CEFRLevel
  notes?: string | null
  languageCode: string
  matchScore: number
  matchSource: 'semantic' | 'keyword' | 'hybrid'
}

export type SemanticSearchResponse = {
  query: string
  learningLanguageCode: string
  uiLanguageCode: string
  usedSemantic: boolean
  items: SemanticVocabularyItem[]
}

export const CEFR_LEVELS: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

type DailyParams = Partial<{
  level: CEFRLevel
  limit: number
  userId: string
  lang: string
  learningLang: string
  setId: string
}>

export function getDailyDeck(params: DailyParams) {
  const search = new URLSearchParams()
  if (params.level) search.set('level', params.level)
  if (params.limit) search.set('limit', String(params.limit))
  if (params.userId) search.set('userId', params.userId)
  if (params.lang) search.set('lang', params.lang)
  if (params.learningLang) search.set('learningLang', params.learningLang)
  if (params.setId) search.set('setId', params.setId)

  return apiFetch<DailyStudyResponse>(`/api/vocabulary/daily?${search.toString()}`)
}

export function recordReview(payload: {
  vocabularyId: string
  outcome: ReviewOutcome
  userId?: string
  lang?: string
  learningLang?: string
}) {
  return apiFetch<VocabularyProgress>('/api/vocabulary/review', { method: 'POST', body: payload })
}

export function fetchSettings(userId?: string, preferredLevel?: CEFRLevel) {
  const search = new URLSearchParams()
  if (userId) search.set('userId', userId)
  if (preferredLevel) search.set('preferredLevel', preferredLevel)
  return apiFetch<StudySettings>(`/api/vocabulary/settings?${search.toString()}`)
}

export function saveSettings(settings: StudySettings) {
  return apiFetch<StudySettings>('/api/vocabulary/settings', { method: 'POST', body: settings })
}

export function semanticSearchVocabulary(params: {
  q: string
  learningLang?: string
  lang?: string
  level?: CEFRLevel
  limit?: number
}) {
  const search = new URLSearchParams()
  search.set('q', params.q)
  if (params.learningLang) search.set('learningLang', params.learningLang)
  if (params.lang) search.set('lang', params.lang)
  if (params.level) search.set('level', params.level)
  if (params.limit) search.set('limit', String(params.limit))
  return apiFetch<SemanticSearchResponse>(`/api/vocabulary/semantic-search?${search.toString()}`)
}
