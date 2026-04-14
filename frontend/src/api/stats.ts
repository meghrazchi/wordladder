import { apiFetch } from './client'

export type UserStats = {
  userId: string
  passed: number
  retried: number
  totalSeen: number
  totalReviews: number
  currentStreak: number
  longestStreak: number
  activeDaysThisWeek: number
  weeklyTarget: number
  weeklyCompleted: number
  weeklyRemaining: number
  weeklyCompletionRate: number
  lastActiveDate?: string
  activityPoints: number
  aiTokens: number
  pointsToNextBonus: number
  nextBonusAtPoints: number
  pointsPerBonusCycle: number
  bonusTokensPerCycle: number
  badges: Array<{
    key: string
    title: string
    description: string
    earned: boolean
    progress: number
    target: number
  }>
}

export function getStats(userId: string, timezone?: string) {
  const search = new URLSearchParams()
  search.set('userId', userId)
  if (timezone) search.set('timezone', timezone)
  return apiFetch<UserStats>(`/api/vocabulary/stats?${search.toString()}`)
}
