import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { apiFetch } from './client'
import { useAppStore } from '../state/useAppStore'

const initialState = {
  username: 'Gast',
  firstName: undefined,
  lastName: undefined,
  userId: undefined,
  level: 'A1' as const,
  dailyWords: 10,
  language: 'en' as const,
  lastSyncedAt: undefined as string | undefined,
  accessToken: undefined as string | undefined,
  refreshToken: undefined as string | undefined,
}

describe('api/client', () => {
  beforeEach(() => {
    useAppStore.setState(initialState)
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  it('adds Authorization header when access token is set', async () => {
    useAppStore.setState({ accessToken: 'token-123' })

    const mockResponse = {
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ hello: 'world' }),
    } as unknown as Response

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse)

    const result = await apiFetch<{ hello: string }>('/api/test')

    expect(result.hello).toBe('world')
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:4000/api/test',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer token-123' }),
      }),
    )
  })

  it('refreshes tokens on 401 then retries the request', async () => {
    const setTokensSpy = vi.spyOn(useAppStore.getState(), 'setTokens')
    useAppStore.setState({ refreshToken: 'refresh-1' })

    const first = {
      ok: false,
      status: 401,
      json: vi.fn().mockResolvedValue({ message: 'Unauthorized' }),
    } as unknown as Response
    const refresh = {
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ accessToken: 'new-at', refreshToken: 'new-rt' }),
    } as unknown as Response
    const success = {
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ ok: true }),
    } as unknown as Response

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(refresh)
      .mockResolvedValueOnce(success)

    const result = await apiFetch<{ ok: boolean }>('/api/protected')

    expect(result.ok).toBe(true)
    expect(setTokensSpy).toHaveBeenCalledWith('new-at', 'new-rt')
    // The retry should include the refreshed Authorization header
    expect(fetchSpy).toHaveBeenLastCalledWith(
      'http://localhost:4000/api/protected',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer new-at' }),
      }),
    )
    expect(fetchSpy).toHaveBeenCalledTimes(3)
  })
})
