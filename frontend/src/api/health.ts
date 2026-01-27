import { apiFetch } from './client'

export type HealthResponse = {
  status: string
  uptime: number
  timestamp: string
}

export function getHealth() {
  return apiFetch<HealthResponse>('/health')
}
