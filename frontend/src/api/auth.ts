import { apiFetch } from './client'
import type { CEFRLevel } from './vocabulary'

export type RegisterPayload = {
  firstName: string
  lastName: string
  email: string
  password: string
  level?: CEFRLevel
  guestId?: string
}

export type LoginPayload = {
  email: string
  password: string
  guestId?: string
}

export type GoogleLoginPayload = {
  idToken: string
  guestId?: string
}

export type TokenPair = {
  accessToken: string
  refreshToken: string
}

export function register(payload: RegisterPayload) {
  return apiFetch<{ message: string }>('/api/auth/register', { method: 'POST', body: payload })
}

export function verifyEmail(token: string, guestId?: string) {
  return apiFetch<{
    message: string
    accessToken?: string
    refreshToken?: string
    userId?: string
    firstName?: string | null
    lastName?: string | null
    name?: string | null
  }>('/api/auth/verify', { method: 'POST', body: { token, guestId } })
}

export function forgotPassword(email: string) {
  return apiFetch<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: { email } })
}

export function resetPassword(token: string, password: string) {
  return apiFetch<{ message: string }>('/api/auth/reset-password', { method: 'POST', body: { token, password } })
}

export function login(payload: LoginPayload) {
  return apiFetch<TokenPair>('/api/auth/login', { method: 'POST', body: payload })
}

export function loginWithGoogle(payload: GoogleLoginPayload) {
  return apiFetch<TokenPair>('/api/auth/google', { method: 'POST', body: payload })
}

export function refreshToken(refreshToken: string) {
  return apiFetch<TokenPair>('/api/auth/refresh', { method: 'POST', body: { refreshToken } })
}
