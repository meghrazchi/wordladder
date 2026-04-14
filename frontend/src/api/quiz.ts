import { apiFetch } from './client'
import type { CEFRLevel } from './vocabulary'

export type QuizMode =
  | 'MCQ_WORD_TO_TRANSLATION'
  | 'MCQ_TRANSLATION_TO_WORD'
  | 'TYPE_TRANSLATION'
  | 'TYPE_WORD'

export type QuizQuestion = {
  questionIndex: number
  vocabularyId: string
  prompt: string
  options?: string[]
}

export type StartQuizRequest = {
  userId: string
  level: CEFRLevel
  mode: QuizMode
  questionCount: number
  vocabularyIds?: string[]
  learningLang?: string
  lang?: string
  timezone?: string
  setId?: string
}

export type StartQuizResponse = {
  attemptId: string
  mode: QuizMode
  level: CEFRLevel
  questionCount: number
  requestedQuestionCount?: number
  source?: 'deck' | 'pool' | 'pool-fallback'
  warning?: string
  usedToday: number
  dailyLimit: number
  remainingToday: number
  questions: QuizQuestion[]
}

export type FinishQuizRequest = {
  userId: string
  durationSec?: number
  answers: Array<{
    questionIndex: number
    answer?: string
    responseMs?: number
  }>
}

export type FinishQuizResponse = {
  attemptId: string
  status: 'COMPLETED'
  mode: QuizMode
  level: CEFRLevel
  questionCount: number
  correctCount: number
  score: number
  accuracy: number
  durationSec?: number | null
  startedAt: string
  finishedAt: string
  answers: Array<{
    questionIndex: number
    vocabularyId: string
    prompt: string
    correctAnswer: string
    selectedAnswer?: string | null
    isCorrect: boolean
    responseMs?: number
  }>
}

export type QuizHistoryResponse = {
  page: number
  limit: number
  total: number
  dailyLimit: number
  usedToday: number
  remainingToday: number
  items: Array<{
    id: string
    level: CEFRLevel
    mode: QuizMode
    questionCount: number
    answeredCount: number
    correctCount: number
    score: number
    accuracy: number
    status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED'
    durationSec?: number | null
    startedAt: string
    finishedAt?: string | null
  }>
}

export type QuizAttemptDetails = {
  id: string
  level: CEFRLevel
  mode: QuizMode
  questionCount: number
  correctCount: number
  score: number
  accuracy: number
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED'
  durationSec?: number | null
  startedAt: string
  finishedAt?: string | null
  questions: QuizQuestion[]
  answers: Array<{
    questionIndex: number
    prompt: string
    correctAnswer: string
    selectedAnswer?: string | null
    isCorrect: boolean
    responseMs?: number | null
  }>
}

export type QuizLimitResponse = {
  dailyLimit: number
  usedToday: number
  remainingToday: number
  timezone: string
}

export function startQuiz(payload: StartQuizRequest) {
  return apiFetch<StartQuizResponse>('/api/quizzes/start', {
    method: 'POST',
    body: payload,
  })
}

export function finishQuiz(attemptId: string, payload: FinishQuizRequest) {
  return apiFetch<FinishQuizResponse>(`/api/quizzes/${attemptId}/finish`, {
    method: 'POST',
    body: payload,
  })
}

export function getQuizHistory(params: {
  userId: string
  timezone?: string
  page?: number
  limit?: number
}) {
  const search = new URLSearchParams()
  search.set('userId', params.userId)
  if (params.timezone) search.set('timezone', params.timezone)
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  return apiFetch<QuizHistoryResponse>(`/api/quizzes/history?${search.toString()}`)
}

export function getQuizAttempt(attemptId: string, userId: string) {
  const search = new URLSearchParams({ userId })
  return apiFetch<QuizAttemptDetails>(`/api/quizzes/${attemptId}?${search.toString()}`)
}

export function getQuizLimit(userId: string, timezone?: string) {
  const search = new URLSearchParams({ userId })
  if (timezone) search.set('timezone', timezone)
  return apiFetch<QuizLimitResponse>(`/api/quizzes/limit?${search.toString()}`)
}
