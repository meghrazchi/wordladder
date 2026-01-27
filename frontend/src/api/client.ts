import { useAppStore } from '../state/useAppStore'

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

type RequestOptions = {
  method?: HttpMethod
  body?: unknown
  headers?: Record<string, string>
}

export async function apiFetch<TResponse>(path: string, options: RequestOptions = {}) {
  const { method = 'GET', body, headers } = options
  const store = useAppStore.getState()
  const authHeaders: Record<string, string> = {}
  if (store.accessToken) {
    authHeaders['Authorization'] = `Bearer ${store.accessToken}`
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  if (response.status === 401 && store.refreshToken) {
    const refreshed = await refreshAccessToken(store.refreshToken)
    if (refreshed) {
      useAppStore.getState().setTokens(refreshed.accessToken, refreshed.refreshToken)
      return apiFetch<TResponse>(path, options)
    }
  }

  if (!response.ok) {
    const message = await safeErrorMessage(response)
    throw new Error(message)
  }

  return (await response.json()) as TResponse
}

async function safeErrorMessage(response: Response) {
  try {
    const payload = await response.json()
    const msg = payload?.message
    if (typeof msg === 'string') return msg
    if (Array.isArray(msg)) return msg.join(', ')
    if (msg && typeof msg === 'object') {
      if (typeof msg.message === 'string') return msg.message
      return JSON.stringify(msg)
    }
    return `Request failed with status ${response.status}`
  } catch (error) {
    console.error('Failed to parse error response', error)
    return `Request failed with status ${response.status}`
  }
}

async function refreshAccessToken(refreshToken: string) {
  try {
    const res = await fetch(`${apiBaseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    if (!res.ok) return null
    return (await res.json()) as { accessToken: string; refreshToken: string }
  } catch (error) {
    console.error('Failed to refresh token', error)
    return null
  }
}
