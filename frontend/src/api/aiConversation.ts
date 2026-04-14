import { apiFetch } from './client'
import type { CEFRLevel } from './vocabulary'

export type ConversationMessage = {
  id: string
  role: 'USER' | 'ASSISTANT'
  content: string
  tokenCost: number
  createdAt: string
}

export type ConversationSession = {
  id: string
  scenario: string
  level: CEFRLevel
  learningLanguageCode: string
  uiLanguageCode: string
  status: 'ACTIVE' | 'CLOSED'
  totalTurns: number
  totalUserMessages: number
  totalAssistantMessages: number
  lastMessageAt: string
  startedAt: string
  latestMessage?: string
}

export type ConversationWallet = {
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

export type StartConversationPayload = {
  userId: string
  level: CEFRLevel
  scenario?: string
  lang?: string
  learningLang?: string
  deckWords?: string[]
}

export type SendConversationMessagePayload = {
  userId: string
  message: string
  deckWords?: string[]
}

export function listConversationSessions(userId: string, page = 1, limit = 20) {
  const search = new URLSearchParams()
  search.set('userId', userId)
  search.set('page', String(page))
  search.set('limit', String(limit))
  return apiFetch<{
    page: number
    limit: number
    total: number
    items: ConversationSession[]
  }>(`/api/ai-conversation/sessions?${search.toString()}`)
}

export function getConversationSession(sessionId: string, userId: string) {
  const search = new URLSearchParams()
  search.set('userId', userId)
  return apiFetch<{
    session: ConversationSession
    messages: ConversationMessage[]
  }>(`/api/ai-conversation/sessions/${sessionId}?${search.toString()}`)
}

export function startConversationSession(payload: StartConversationPayload) {
  return apiFetch<{
    session: ConversationSession
    wallet: ConversationWallet
    messages: ConversationMessage[]
  }>('/api/ai-conversation/sessions/start', {
    method: 'POST',
    body: payload,
  })
}

export function sendConversationMessage(
  sessionId: string,
  payload: SendConversationMessagePayload,
) {
  return apiFetch<{
    session: ConversationSession
    wallet: ConversationWallet
    messages: ConversationMessage[]
  }>(`/api/ai-conversation/sessions/${sessionId}/message`, {
    method: 'POST',
    body: payload,
  })
}

export function closeConversationSession(sessionId: string, userId: string) {
  return apiFetch<{ status: 'ACTIVE' | 'CLOSED' }>(
    `/api/ai-conversation/sessions/${sessionId}/close`,
    {
      method: 'POST',
      body: { userId },
    },
  )
}
