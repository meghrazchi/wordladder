import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CEFRLevel } from '../api/vocabulary'
import type { SupportedLanguage } from '../i18n'

type AppState = {
  username: string
  firstName?: string
  lastName?: string
  userId?: string
  level: CEFRLevel
  dailyWords: number
  language: SupportedLanguage
  learningLang: string
  lastSyncedAt?: string
  accessToken?: string
  refreshToken?: string
  setUsername: (value: string) => void
  setNameParts: (first?: string, last?: string) => void
  setUserId: (value: string) => void
  setLevel: (value: CEFRLevel) => void
  setDailyWords: (value: number) => void
  setLanguage: (value: AppState['language']) => void
  setLearningLang: (value: AppState['learningLang']) => void
  setLastSyncedAt: (value: string) => void
  setTokens: (accessToken?: string, refreshToken?: string) => void
  clearUser: () => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      username: 'Gast',
      firstName: undefined,
      lastName: undefined,
      userId: undefined,
      level: 'A1',
      dailyWords: 10,
      language: 'en',
      learningLang: 'de',
      lastSyncedAt: undefined,
      accessToken: undefined,
      refreshToken: undefined,
      setUsername: (value) => set({ username: value }),
      setNameParts: (first, last) => set({ firstName: first, lastName: last }),
      setUserId: (value) =>
        set((_state) => {
          if (!value) return { userId: undefined }
          const isGuest = value.startsWith('g-')
          return { userId: isGuest ? value : value }
        }),
      setLevel: (value) => set({ level: value }),
      setDailyWords: (value) => set({ dailyWords: value }),
      setLanguage: (value) => set({ language: value }),
      setLearningLang: (value) => set({ learningLang: value }),
      setLastSyncedAt: (value) => set({ lastSyncedAt: value }),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      clearUser: () =>
        set({
          userId: undefined,
          accessToken: undefined,
          refreshToken: undefined,
          username: 'Gast',
          firstName: undefined,
          lastName: undefined,
        }),
    }),
    {
      name: 'wort-ladder-settings',
    },
  ),
)
