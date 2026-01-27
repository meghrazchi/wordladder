import { apiFetch } from './client'

export type UserStats = {
  userId: string
  passed: number
  retried: number
  totalSeen: number
}

export function getStats(userId: string) {
  return apiFetch<UserStats>(`/api/vocabulary/stats?userId=${userId}`)
}
