import { apiFetch } from './client'

export type WritingReviewIssue = {
  id: string
  start: number
  end: number
  original: string
  replacement: string
  explanation: string
  category: 'grammar' | 'spelling' | 'punctuation' | 'word_choice' | 'style' | 'other'
  severity: 'low' | 'medium' | 'high'
}

export type WritingReviewRecord = {
  id: string
  userId: string
  uiLanguageCode: string
  detectedLanguageCode?: string | null
  sourceText: string
  correctedText: string
  feedbackSummary?: string | null
  score: number
  issueCount: number
  pointsAwarded: number
  tokenCost: number
  model?: string | null
  createdAt: string
}

export type WritingReviewWallet = {
  userId: string
  activityPoints: number
  aiTokens: number
  pointsPerBonusCycle: number
  bonusTokensPerCycle: number
  pointsToNextBonus: number
  nextBonusAtPoints: number
  lifetimePoints: number
  lifetimeBonusTokens: number
  lifetimeAdminGrantedTokens: number
  lifetimeSpentTokens: number
}

export type ReviewWritingPayload = {
  userId: string
  text: string
  lang?: string
}

export function reviewWriting(payload: ReviewWritingPayload) {
  return apiFetch<{
    review: WritingReviewRecord
    issues: WritingReviewIssue[]
    wallet: WritingReviewWallet
    pointsAwarded: number
  }>('/api/ai-writing-review/review', {
    method: 'POST',
    body: payload,
  })
}

export function listWritingReviewHistory(userId: string, page = 1, limit = 20) {
  const search = new URLSearchParams()
  search.set('userId', userId)
  search.set('page', String(page))
  search.set('limit', String(limit))
  return apiFetch<{
    page: number
    limit: number
    total: number
    items: Array<WritingReviewRecord & { sourcePreview: string }>
  }>(`/api/ai-writing-review/history?${search.toString()}`)
}

export function getWritingReview(reviewId: string, userId: string) {
  const search = new URLSearchParams()
  search.set('userId', userId)
  return apiFetch<{
    review: WritingReviewRecord
    issues: WritingReviewIssue[]
  }>(`/api/ai-writing-review/${reviewId}?${search.toString()}`)
}
