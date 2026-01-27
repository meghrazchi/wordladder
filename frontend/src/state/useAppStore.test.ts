import { describe, it, expect, beforeEach } from 'vitest'
import { useAppStore } from './useAppStore'

const resetState = () =>
  useAppStore.setState({
    username: 'Gast',
    firstName: undefined,
    lastName: undefined,
    userId: undefined,
    level: 'A1',
    dailyWords: 10,
    language: 'en',
    lastSyncedAt: undefined,
    accessToken: undefined,
    refreshToken: undefined,
  })

describe('useAppStore', () => {
  beforeEach(() => {
    resetState()
  })

  it('sets and clears tokens via setTokens/clearUser', () => {
    useAppStore.getState().setTokens('at', 'rt')
    expect(useAppStore.getState().accessToken).toBe('at')
    expect(useAppStore.getState().refreshToken).toBe('rt')

    useAppStore.getState().clearUser()
    expect(useAppStore.getState().accessToken).toBeUndefined()
    expect(useAppStore.getState().refreshToken).toBeUndefined()
    expect(useAppStore.getState().username).toBe('Gast')
  })

  it('stores level and dailyWords preferences', () => {
    useAppStore.getState().setLevel('B2')
    useAppStore.getState().setDailyWords(5)

    expect(useAppStore.getState().level).toBe('B2')
    expect(useAppStore.getState().dailyWords).toBe(5)
  })
})
