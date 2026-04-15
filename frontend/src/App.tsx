import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import AccountCircleIcon from '@mui/icons-material/AccountCircle'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CloudOutlinedIcon from '@mui/icons-material/CloudOutlined'
import HistoryEduIcon from '@mui/icons-material/HistoryEdu'
import LoginIcon from '@mui/icons-material/Login'
import MenuIcon from '@mui/icons-material/Menu'
import LogoutIcon from '@mui/icons-material/Logout'
import PersonIcon from '@mui/icons-material/Person'
import ForumIcon from '@mui/icons-material/Forum'
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh'
import ReplayIcon from '@mui/icons-material/Replay'
import ScheduleIcon from '@mui/icons-material/Schedule'
import QuizIcon from '@mui/icons-material/Quiz'
import SchoolIcon from '@mui/icons-material/School'
import SettingsIcon from '@mui/icons-material/Settings'
import TravelExploreIcon from '@mui/icons-material/TravelExplore'
import SwipeLeftIcon from '@mui/icons-material/SwipeLeft'
import SwipeRightIcon from '@mui/icons-material/SwipeRight'
import VerifiedIcon from '@mui/icons-material/Verified'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'
import {
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Avatar,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  Divider,
  Alert,
  FormControl,
  FormHelperText,
  InputLabel,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Select,
  Stack,
  Tab,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
  Snackbar,
  IconButton,
  useMediaQuery,
} from '@mui/material'
import Tabs from '@mui/material/Tabs'
import Grid from '@mui/material/GridLegacy'
import { useTheme } from '@mui/material/styles'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getHealth } from './api/health'
import {
  CEFR_LEVELS,
  getDailyDeck,
  recordReview,
  fetchSettings,
  saveSettings,
  semanticSearchVocabulary,
} from './api/vocabulary'
import { getLanguages, getStudyConfig, type FeaturedSet, type StudyConfig } from './api/config'
import { getStats, type UserStats } from './api/stats'
import {
  forgotPassword,
  login,
  loginWithGoogle,
  register,
  resetPassword,
  verifyEmail,
  type TokenPair,
} from './api/auth'
import type {
  DailyStudyResponse,
  ReviewOutcome,
  StudySettings,
  VocabularyCard,
} from './api/vocabulary'
import { useAppStore } from './state/useAppStore'
import { LANG_OPTIONS, getDirection, sortLanguageOptions, t } from './i18n'
import QuizPage from './features/quiz/QuizPage'
import ConversationPage from './features/conversation/ConversationPage'
import WritingReviewPage from './features/writing/WritingReviewPage'

const SPEECH_LANG_MAP: Record<string, string> = {
  ar: 'ar-SA',
  de: 'de-DE',
  en: 'en-US',
  es: 'es-ES',
  fa: 'fa-IR',
  fr: 'fr-FR',
}

const SPEECH_VOICE_HINTS: Record<string, string[]> = {
  ar: ['arabic', 'العربية'],
  de: ['german', 'deutsch'],
  en: ['english'],
  es: ['spanish', 'espanol', 'español'],
  fa: ['persian', 'farsi'],
  fr: ['french', 'francais', 'français'],
}

const RTL_LANGUAGE_CODES = new Set(['ar', 'fa'])

function normalizeSpeechLocale(value?: string) {
  return value?.trim().toLowerCase().replace(/_/g, '-')
}

function getContentDirection(languageCode?: string): 'ltr' | 'rtl' {
  return RTL_LANGUAGE_CODES.has(languageCode?.trim().toLowerCase() ?? '') ? 'rtl' : 'ltr'
}

type DecodedAccessToken = {
  sub?: string
  email?: string
  firstName?: string | null
  lastName?: string | null
  name?: string | null
}

type AppPage = 'study' | 'quiz' | 'conversation' | 'writing' | 'settings' | 'profile'

const APP_PAGE_TO_PATH: Record<AppPage, string> = {
  study: '/study',
  quiz: '/quiz',
  conversation: '/conversation',
  writing: '/writing',
  settings: '/settings',
  profile: '/profile',
}

function getAppPageFromPath(pathname: string): AppPage {
  if (pathname.startsWith('/quiz')) return 'quiz'
  if (pathname.startsWith('/conversation')) return 'conversation'
  if (pathname.startsWith('/writing')) return 'writing'
  if (pathname.startsWith('/settings')) return 'settings'
  if (pathname.startsWith('/profile')) return 'profile'
  return 'study'
}

function App() {
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const {
    username,
    setUsername,
    firstName,
    lastName,
    level,
    setLevel,
    dailyWords,
    setDailyWords,
    userId,
    setUserId,
    setTokens,
    clearUser,
    language,
    setLanguage,
    learningLang,
    setLearningLang,
    setNameParts,
  } = useAppStore()
  const [deck, setDeck] = useState<VocabularyCard[]>([])
  const [swipe, setSwipe] = useState<'left' | 'right' | null>(null)
  const [stats, setStats] = useState<UserStats>()
  const activePage = useMemo(() => getAppPageFromPath(location.pathname), [location.pathname])
  const [accountMenuAnchorEl, setAccountMenuAnchorEl] = useState<null | HTMLElement>(null)
  const [showRegistrationPrompt, setShowRegistrationPrompt] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login')
  const [authFields, setAuthFields] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    level: 'A1',
  })
  const [authError, setAuthError] = useState<string | null>(null)
  const [semanticSearchInput, setSemanticSearchInput] = useState('')
  const [debouncedSemanticSearchInput, setDebouncedSemanticSearchInput] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [notificationsEnabled, setNotificationsEnabled] = useState(true)
  const [weeklyReviewGoal, setWeeklyReviewGoal] = useState(70)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotMessage, setForgotMessage] = useState<string | null>(null)
  const [forgotError, setForgotError] = useState<string | null>(null)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [resetToken, setResetToken] = useState<string | null>(null)
  const [resetPasswordValue, setResetPasswordValue] = useState('')
  const [resetMessage, setResetMessage] = useState<string | null>(null)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetLoading, setResetLoading] = useState(false)
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? ''
  const googleSignInEnabled = Boolean(googleClientId)
  const googleButtonRef = useRef<HTMLDivElement | null>(null)
  const [googleButtonStatus, setGoogleButtonStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle')
  const [toast, setToast] = useState<{
    open: boolean
    message: string
    severity: 'success' | 'info' | 'warning' | 'error'
  }>({
    open: false,
    message: '',
    severity: 'info',
  })
  const [selectedSetId, setSelectedSetId] = useState('')
  const tt = useCallback((key: Parameters<typeof t>[1]) => t(language as any, key), [language])
  const theme = useTheme()
  const isSmallScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const uiDirection = getDirection(language)
  const isRtl = uiDirection === 'rtl'
  const accountMenuHorizontal: 'left' | 'right' = isRtl ? 'left' : 'right'
  const userTimezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    } catch {
      return 'UTC'
    }
  }, [])

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedSemanticSearchInput(semanticSearchInput.trim())
    }, 280)
    return () => window.clearTimeout(handle)
  }, [semanticSearchInput])
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([])
  const speak = useCallback(
    (text?: string, lang?: string) => {
      if (!canSpeak || !text) {
        setToast({ open: true, message: tt('ttsNotSupported'), severity: 'info' })
        return
      }

      const requestedLang = normalizeSpeechLocale(lang)
      const normalizedLang = requestedLang
        ? (SPEECH_LANG_MAP[requestedLang] ?? requestedLang)
        : undefined
      const languageBase = normalizedLang?.split('-')[0]
      const availableVoices = speechVoices.length
        ? speechVoices
        : window.speechSynthesis.getVoices()
      const utterance = new SpeechSynthesisUtterance(text)
      if (normalizedLang) {
        const matchedVoice =
          availableVoices.find(
            (voice) => normalizeSpeechLocale(voice.lang) === normalizedLang.toLowerCase(),
          ) ??
          availableVoices.find((voice) =>
            normalizeSpeechLocale(voice.lang)?.startsWith(`${languageBase}-`),
          ) ??
          availableVoices.find((voice) => normalizeSpeechLocale(voice.lang) === languageBase) ??
          availableVoices.find((voice) => {
            const voiceName = voice.name.toLowerCase()
            return Boolean(
              languageBase &&
              SPEECH_VOICE_HINTS[languageBase]?.some((hint) => voiceName.includes(hint)),
            )
          })
        if (matchedVoice) {
          utterance.voice = matchedVoice
          utterance.lang = matchedVoice.lang
        } else {
          const fallbackVoice = availableVoices.find((voice) => voice.default) ?? availableVoices[0]
          if (fallbackVoice) {
            utterance.voice = fallbackVoice
            utterance.lang = fallbackVoice.lang
          } else {
            utterance.lang = normalizedLang
          }
          if (availableVoices.length) {
            setToast({ open: true, message: tt('ttsVoiceUnavailable'), severity: 'info' })
          }
        }
      }
      utterance.rate = 0.95
      utterance.onerror = () => {
        setToast({ open: true, message: tt('ttsVoiceUnavailable'), severity: 'warning' })
      }
      window.speechSynthesis.cancel()
      window.speechSynthesis.resume()
      window.speechSynthesis.speak(utterance)
    },
    [canSpeak, speechVoices, tt],
  )
  const [hydrated, setHydrated] = useState<boolean>(
    (useAppStore as any).persist?.hasHydrated?.() ?? false,
  )
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const extractError = useCallback((err: unknown) => {
    const unpackMessage = (value: unknown): string => {
      if (typeof value === 'string') return value
      if (Array.isArray(value)) return value.join(', ')
      return 'Something went wrong'
    }

    if (err instanceof Error) {
      try {
        const parsed = JSON.parse(err.message)
        if (parsed?.message) return unpackMessage(parsed.message)
      } catch {
        /* ignore */
      }
      return err.message
    }
    if (typeof err === 'string') {
      try {
        const parsed = JSON.parse(err)
        if (parsed?.message) return unpackMessage(parsed.message)
      } catch {
        /* ignore */
      }
      return err
    }
    if (Array.isArray(err)) return err.join(', ')
    if (err && typeof err === 'object') {
      const maybeMsg = (err as { message?: unknown }).message
      if (typeof maybeMsg === 'string') return maybeMsg
      if (Array.isArray(maybeMsg)) return maybeMsg.join(', ')
      try {
        return JSON.stringify(err)
      } catch {
        return 'Something went wrong'
      }
    }
    return 'Something went wrong'
  }, [])

  const decodeAccessToken = useCallback((accessToken: string): DecodedAccessToken => {
    const [, rawPayload] = accessToken.split('.')
    if (!rawPayload) {
      throw new Error('Invalid access token')
    }
    const normalized = rawPayload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    return JSON.parse(window.atob(padded)) as DecodedAccessToken
  }, [])

  const applyAuthenticatedSession = useCallback(
    (tokens: TokenPair, overrides: Partial<DecodedAccessToken> = {}) => {
      const decoded = { ...decodeAccessToken(tokens.accessToken), ...overrides }
      if (!decoded.sub) {
        throw new Error('Missing user id in access token')
      }

      const fullName = [decoded.firstName, decoded.lastName].filter(Boolean).join(' ').trim()
      setUserId(decoded.sub)
      setNameParts(decoded.firstName ?? undefined, decoded.lastName ?? undefined)
      setUsername(decoded.name || fullName || decoded.email?.split('@')[0] || 'User')
      setTokens(tokens.accessToken, tokens.refreshToken)
      setShowAuthModal(false)
      setShowRegistrationPrompt(false)
      setMobileMenuOpen(false)
    },
    [decodeAccessToken, setNameParts, setTokens, setUserId, setUsername],
  )

  useEffect(() => {
    document.title = tt('appTitle')
  }, [language, tt])

  useEffect(() => {
    if (!canSpeak) return

    const loadVoices = () => {
      setSpeechVoices(window.speechSynthesis.getVoices())
    }

    loadVoices()
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices)
  }, [canSpeak])

  useEffect(() => {
    const unsub = (useAppStore as any).persist?.onFinish?.(() => setHydrated(true))
    setHydrated((useAppStore as any).persist?.hasHydrated?.() ?? true)
    return () => unsub?.()
  }, [])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.pathname === '/verify') {
      const token = url.searchParams.get('token')
      if (token) {
        setVerifyMessage(tt('loading'))
        verifyEmail(token, userId?.startsWith('g-') ? userId : undefined)
          .then((res) => {
            setVerifyMessage(res.message ?? 'Email verified.')
            setVerifyError(null)
            if (res.accessToken && res.refreshToken) {
              applyAuthenticatedSession(
                {
                  accessToken: res.accessToken,
                  refreshToken: res.refreshToken,
                },
                {
                  sub: res.userId,
                  firstName: res.firstName,
                  lastName: res.lastName,
                  name: res.name,
                },
              )
            }
            setToast({
              open: true,
              message: res.message ?? tt('emailVerified'),
              severity: 'success',
            })
            // redirect to home after brief delay
            setTimeout(() => {
              window.history.replaceState({}, '', '/')
            }, 1500)
          })
          .catch((error: unknown) => {
            setVerifyError(extractError(error))
            setVerifyMessage(null)
            setToast({ open: true, message: extractError(error), severity: 'error' })
            // still redirect after showing error briefly
            setTimeout(() => {
              window.history.replaceState({}, '', '/')
            }, 1800)
          })
      } else {
        setVerifyError('Missing token')
      }
    }
    if (url.pathname === '/reset') {
      const token = url.searchParams.get('token')
      if (token) {
        setResetToken(token)
        setResetError(null)
        setResetMessage(null)
      } else {
        setResetError('Missing token')
      }
    } else {
      setResetToken(null)
    }
  }, [applyAuthenticatedSession, extractError, tt, userId])

  useEffect(() => {
    if (!hydrated) return
    if (!userId && typeof crypto !== 'undefined' && crypto.randomUUID) {
      setUserId(`g-${crypto.randomUUID()}`)
    }
  }, [hydrated, setUserId, userId])

  const {
    data: health,
    isLoading: healthLoading,
    isError: healthError,
  } = useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    refetchInterval: 30_000,
  })

  const { data: languageConfig } = useQuery({
    queryKey: ['languages'],
    queryFn: getLanguages,
    staleTime: 5 * 60_000,
  })

  const { data: studyConfig } = useQuery<StudyConfig>({
    queryKey: ['study-config'],
    queryFn: getStudyConfig,
    staleTime: 5 * 60_000,
  })

  const [availableLearningLanguages, setAvailableLearningLanguages] = useState(LANG_OPTIONS)
  const availableLevels = useMemo(
    () => (studyConfig?.enabledLevels?.length ? studyConfig.enabledLevels : CEFR_LEVELS),
    [studyConfig],
  )
  const featuredSets = studyConfig?.featuredSets ?? []
  const maxDailyWordsAllowed =
    (userId?.startsWith('g-') ? studyConfig?.guestDailyNewWords : studyConfig?.maxDailyNewWords) ??
    50
  const activeLearningLanguageLabel = useMemo(
    () =>
      availableLearningLanguages.find((lang) => lang.code === learningLang)?.label ??
      learningLang.toUpperCase(),
    [availableLearningLanguages, learningLang],
  )
  const selectedFeaturedSet = useMemo(
    () => featuredSets.find((set) => set.id === selectedSetId),
    [featuredSets, selectedSetId],
  )

  useEffect(() => {
    if (!languageConfig) return
    const active = sortLanguageOptions(
      languageConfig.filter((lang) => lang.active),
    ) as typeof LANG_OPTIONS
    if (active.length) {
      setAvailableLearningLanguages(active)
      if (!active.find((l) => l.code === learningLang)) {
        setLearningLang(active[0].code)
      }
    }
  }, [languageConfig, learningLang, setLearningLang])

  useEffect(() => {
    if (!availableLevels.length) return
    if (!availableLevels.includes(level)) {
      setLevel(availableLevels[0])
    }
  }, [availableLevels, level, setLevel])

  useEffect(() => {
    if (!availableLevels.length) return
    if (!availableLevels.includes(authFields.level as (typeof availableLevels)[number])) {
      setAuthFields((current) => ({ ...current, level: availableLevels[0] }))
    }
  }, [authFields.level, availableLevels])

  useEffect(() => {
    if (!selectedSetId) return
    if (!featuredSets.some((set) => set.id === selectedSetId)) {
      setSelectedSetId('')
    }
  }, [featuredSets, selectedSetId])

  useEffect(() => {
    if (selectedFeaturedSet && selectedFeaturedSet.languageCode !== learningLang) {
      setSelectedSetId('')
    }
  }, [learningLang, selectedFeaturedSet])

  useEffect(() => {
    if (dailyWords > maxDailyWordsAllowed) {
      setDailyWords(maxDailyWordsAllowed)
    }
  }, [dailyWords, maxDailyWordsAllowed, setDailyWords])

  useEffect(() => {
    document.documentElement.dir = uiDirection
  }, [uiDirection])

  useEffect(() => {
    if (!isSmallScreen) setMobileMenuOpen(false)
  }, [isSmallScreen])

  const handleGoogleCredential = useCallback(
    async (credential?: string) => {
      if (!credential) {
        setAuthError(tt('googleLoginFailed'))
        return
      }

      try {
        setAuthError(null)
        setAuthLoading(true)
        const tokens = await loginWithGoogle({
          idToken: credential,
          guestId: userId?.startsWith('g-') ? userId : undefined,
        })
        applyAuthenticatedSession(tokens)
      } catch (error) {
        const message = extractError(error)
        setAuthError(message === 'Failed to fetch' ? tt('googleLoginFailed') : message)
      } finally {
        setAuthLoading(false)
      }
    },
    [applyAuthenticatedSession, extractError, tt, userId],
  )

  const openLoginModal = useCallback(() => {
    setAuthTab('login')
    setAuthError(null)
    setShowRegistrationPrompt(false)
    setShowAuthModal(true)
  }, [])

  const applyFeaturedSet = useCallback(
    (set?: FeaturedSet) => {
      if (!set) {
        setSelectedSetId('')
        return
      }

      setSelectedSetId((current) => (current === set.id ? '' : set.id))
      if (set.languageCode && set.languageCode !== learningLang) {
        setLearningLang(set.languageCode)
      }
      if (set.levelHint && availableLevels.includes(set.levelHint)) {
        setLevel(set.levelHint)
      }
    },
    [availableLevels, learningLang, setLearningLang, setLevel],
  )

  const renderGoogleButton = useCallback(() => {
    if (!googleButtonRef.current || !window.google?.accounts.id) {
      return false
    }

    googleButtonRef.current.innerHTML = ''
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: (response) => {
        void handleGoogleCredential(response.credential)
      },
    })
    window.google.accounts.id.renderButton(googleButtonRef.current, {
      theme: 'filled_blue',
      size: 'large',
      shape: 'pill',
      text: authTab === 'register' ? 'signup_with' : 'signin_with',
      width: googleButtonRef.current.clientWidth || 320,
      locale: language,
    })
    setGoogleButtonStatus('ready')
    return true
  }, [authTab, googleClientId, handleGoogleCredential, language])

  useEffect(() => {
    if (!showAuthModal) {
      if (googleButtonRef.current) {
        googleButtonRef.current.innerHTML = ''
      }
      setGoogleButtonStatus('idle')
      return
    }

    if (!googleSignInEnabled) {
      setGoogleButtonStatus('idle')
      return
    }

    let cancelled = false
    let attempts = 0
    let retryTimer: number | undefined

    const tryRender = () => {
      if (cancelled) {
        return
      }
      if (renderGoogleButton()) {
        return
      }
      if (attempts >= 10) {
        setGoogleButtonStatus('error')
        return
      }
      attempts += 1
      retryTimer = window.setTimeout(tryRender, 120)
    }

    const handleLoad = () => {
      if (cancelled) {
        return
      }
      setGoogleButtonStatus('loading')
      tryRender()
    }

    const handleError = () => {
      if (cancelled) {
        return
      }
      setGoogleButtonStatus('error')
    }

    if (window.google?.accounts.id) {
      handleLoad()
      return () => {
        cancelled = true
        if (retryTimer) {
          window.clearTimeout(retryTimer)
        }
      }
    }

    setGoogleButtonStatus('loading')
    const existingScript = document.getElementById(
      'google-identity-services',
    ) as HTMLScriptElement | null

    if (existingScript) {
      existingScript.addEventListener('load', handleLoad)
      existingScript.addEventListener('error', handleError)
      return () => {
        cancelled = true
        if (retryTimer) {
          window.clearTimeout(retryTimer)
        }
        existingScript.removeEventListener('load', handleLoad)
        existingScript.removeEventListener('error', handleError)
      }
    }

    const script = document.createElement('script')
    script.id = 'google-identity-services'
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.addEventListener('load', handleLoad)
    script.addEventListener('error', handleError)
    document.head.appendChild(script)

    return () => {
      cancelled = true
      if (retryTimer) {
        window.clearTimeout(retryTimer)
      }
      script.removeEventListener('load', handleLoad)
      script.removeEventListener('error', handleError)
    }
  }, [googleSignInEnabled, renderGoogleButton, showAuthModal])

  const { data: settingsData, isFetching: settingsLoading } = useQuery<StudySettings>({
    queryKey: ['settings', userId],
    enabled: hydrated && !!userId && !userId.startsWith('g-'),
    queryFn: () => fetchSettings(userId),
    staleTime: 5 * 60_000,
  })

  useEffect(() => {
    if (!settingsData) return
    setLevel(settingsData.preferredLevel)
    setDailyWords(settingsData.dailyNewWords)
    setWeeklyReviewGoal(settingsData.weeklyReviewGoal || 70)
    setNotificationsEnabled(settingsData.notificationsEnabled)
  }, [settingsData, setDailyWords, setLevel, setNotificationsEnabled])

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      saveSettings({
        userId,
        preferredLevel: level,
        dailyNewWords: dailyWords,
        dailyReviewLimit: Math.max(dailyWords, 20),
        weeklyReviewGoal: Math.min(1400, Math.max(1, weeklyReviewGoal)),
        notificationsEnabled,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', userId] })
      queryClient.invalidateQueries({ queryKey: ['daily', level, userId, language, learningLang] })
      setToast({ open: true, message: tt('saved'), severity: 'success' })
    },
    onError: (error: unknown) => {
      setToast({ open: true, message: extractError(error), severity: 'error' })
    },
  })

  const { data: studyData, isLoading: studyLoading } = useQuery<DailyStudyResponse>({
    queryKey: ['daily', level, userId, language, learningLang, selectedSetId],
    queryFn: () =>
      getDailyDeck({
        level,
        userId,
        limit: dailyWords,
        lang: language,
        learningLang,
        setId: selectedSetId || undefined,
      }),
    enabled: hydrated,
    staleTime: 60_000,
  })

  const semanticSearchEnabled =
    hydrated && activePage === 'study' && debouncedSemanticSearchInput.length >= 2
  const semanticSearchQuery = useQuery({
    queryKey: [
      'semantic-search',
      debouncedSemanticSearchInput,
      learningLang,
      language,
      level,
    ],
    queryFn: () =>
      semanticSearchVocabulary({
        q: debouncedSemanticSearchInput,
        learningLang,
        lang: language,
        level,
        limit: 8,
      }),
    enabled: semanticSearchEnabled,
    staleTime: 30_000,
  })

  useEffect(() => {
    if (!userId) return
    if (userId.startsWith('g-')) {
      setStats(undefined)
      return
    }
    void getStats(userId, userTimezone)
      .then(setStats)
      .catch(() => setStats(undefined))
  }, [userId, userTimezone])

  useEffect(() => {
    if (!studyData) return
    const priority = [...(studyData.due ?? []), ...(studyData.cards ?? [])]
    const seen = new Set<string>()
    const unique = priority.filter((card) => {
      if (seen.has(card.id)) return false
      seen.add(card.id)
      return true
    })
    setDeck(unique)
  }, [studyData])

  useEffect(() => {
    if (!studyData?.isGuest) {
      setShowRegistrationPrompt(false)
      return
    }
    const reachedLimit =
      (typeof studyData.dailyLimit === 'number' &&
        typeof studyData.returnedCount === 'number' &&
        studyData.returnedCount >= studyData.dailyLimit) ||
      Boolean(studyData.registrationRequired)

    setShowRegistrationPrompt(reachedLimit)
  }, [studyData])

  const reviewMutation = useMutation({
    mutationFn: (payload: { vocabularyId: string; outcome: ReviewOutcome }) =>
      recordReview({ ...payload, userId, lang: language, learningLang }),
    onSuccess: () => {
      if (!userId || userId.startsWith('g-')) return
      void getStats(userId, userTimezone)
        .then(setStats)
        .catch(() => undefined)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['daily', level, userId, language, learningLang] }),
    onError: (error: unknown) => {
      console.error('Review update failed', error)
      setToast({ open: true, message: tt('reviewSaveError'), severity: 'error' })
    },
  })

  const statusChip = useMemo(() => {
    if (healthLoading) return <Chip color="secondary" label={tt('statusChecking')} />
    if (healthError || !health) {
      return <Chip color="warning" label={tt('statusDown')} icon={<WarningAmberIcon />} />
    }
    return <Chip color="success" label={tt('statusUp')} icon={<VerifiedIcon />} />
  }, [health, healthError, healthLoading])

  const displayName =
    [firstName, lastName].filter(Boolean).join(' ').trim() || username || tt('userChip')
  const guestChipLabel =
    !studyData?.isGuest || !userId || isSmallScreen
      ? tt('guestChip')
      : `${tt('guestChip')} (${userId})`
  const wrappingTextSx = {
    minWidth: 0,
    overflowWrap: 'anywhere',
    wordBreak: 'break-word',
    hyphens: 'auto',
  }
  const headerChipSx = {
    maxWidth: { xs: '100%', sm: 320 },
    minWidth: 0,
    '& .MuiChip-label': {
      display: 'block',
      maxWidth: '100%',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  }

  const currentCard = deck[0]
  const accountMenuOpen = Boolean(accountMenuAnchorEl)
  const closeAccountMenu = () => setAccountMenuAnchorEl(null)
  const openAccountMenu = (event: MouseEvent<HTMLElement>) =>
    setAccountMenuAnchorEl(event.currentTarget)
  const navigatePage = (page: AppPage) => {
    navigate(APP_PAGE_TO_PATH[page])
    closeAccountMenu()
    setMobileMenuOpen(false)
  }

  const handleLogout = () => {
    clearUser()
    navigate(APP_PAGE_TO_PATH.study)
    setStats(undefined)
    setDeck([])
    queryClient.removeQueries({ queryKey: ['settings'] })
    queryClient.removeQueries({ queryKey: ['stats'] })
    queryClient.removeQueries({ queryKey: ['daily'] })
  }
  const handleAuthSubmit = useCallback(async () => {
    try {
      setAuthError(null)
      setAuthLoading(true)

      if (authTab === 'login') {
        const tokens = await login({
          email: authFields.email,
          password: authFields.password,
          guestId: userId?.startsWith('g-') ? userId : undefined,
        })
        applyAuthenticatedSession(tokens)
        return
      }

      await register({
        firstName: authFields.firstName,
        lastName: authFields.lastName,
        email: authFields.email,
        password: authFields.password,
        level: authFields.level as typeof level,
        guestId: userId?.startsWith('g-') ? userId : undefined,
      })
      setAuthError('Registration successful. Check your email to verify.')
      setAuthTab('login')
    } catch (error) {
      console.error(error)
      setAuthError(extractError(error))
    } finally {
      setAuthLoading(false)
    }
  }, [
    applyAuthenticatedSession,
    authFields.email,
    authFields.firstName,
    authFields.lastName,
    authFields.level,
    authFields.password,
    authTab,
    extractError,
    level,
    userId,
  ])

  const handleOutcome = (outcome: ReviewOutcome) => {
    if (!currentCard) return
    setSwipe(outcome === 'PASS' ? 'right' : 'left')
    reviewMutation.mutate({ vocabularyId: currentCard.id, outcome })

    setDeck((prev) => {
      const [, ...rest] = prev
      if (outcome === 'RETRY') {
        return [...rest, { ...currentCard, status: 'DUE' }]
      }
      return rest
    })

    setTimeout(() => setSwipe(null), 250)
  }

  const heroStats = [
    { label: tt('cardsQueued'), value: deck.length ?? 0 },
    { label: tt('dueReviews'), value: studyData?.schedule?.due ?? 0 },
    { label: tt('levelLabel'), value: level },
    ...(stats
      ? [
          { label: 'Streak', value: `${stats.currentStreak}d` },
          { label: 'Weekly Goal', value: `${stats.weeklyCompleted}/${stats.weeklyTarget}` },
          { label: 'AI Tokens', value: stats.aiTokens },
          { label: 'Activity Points', value: stats.activityPoints },
          { label: tt('passed'), value: stats.passed },
          { label: tt('retried'), value: stats.retried },
        ]
      : []),
  ]

  const renderCard = () => {
    if (studyLoading) {
      return (
        <Stack alignItems="center" justifyContent="center" minHeight={280} spacing={2}>
          <CircularProgress color="secondary" />
          <Typography variant="body2" color="text.secondary">
            {tt('preparingDeck')}
          </Typography>
        </Stack>
      )
    }

    if (!currentCard) {
      return (
        <Stack alignItems="center" justifyContent="center" minHeight={280} spacing={2}>
          <CheckCircleIcon color="success" fontSize="large" />
          <Typography variant="h6">{tt('noCardsTitle')}</Typography>
          <Typography variant="body2" color="text.secondary" align="center">
            {tt('noCardsBody')}
          </Typography>
        </Stack>
      )
    }

    const cardContentDirection = getContentDirection(currentCard.languageCode)
    const exampleDirection = getContentDirection(currentCard.languageCode)

    return (
      <Stack spacing={3}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
          <Chip size="small" color="primary" label={`#${currentCard.rank}`} />
          <Chip size="small" variant="outlined" label={currentCard.pos} />
          <Chip size="small" variant="outlined" label={currentCard.level} />
          {currentCard.progress?.visits ? (
            <Chip
              size="small"
              color="secondary"
              label={`${currentCard.progress.visits} ${tt('visits')}`}
            />
          ) : (
            <Chip size="small" color="secondary" label={tt('newCard')} />
          )}
        </Stack>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr) auto',
              sm: 'minmax(0, 1fr) auto auto',
            },
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Typography
            variant={isSmallScreen ? 'h4' : 'h3'}
            className="font-bold tracking-tight"
            dir={cardContentDirection}
            sx={{
              ...wrappingTextSx,
              gridColumn: { xs: '1 / -1', sm: 'auto' },
              textAlign: 'start',
            }}
          >
            {currentCard.word}
          </Typography>
          <Typography
            variant="body1"
            color="text.secondary"
            className="text-right"
            sx={{
              ...wrappingTextSx,
              textAlign: { xs: 'left', sm: 'right' },
            }}
          >
            {currentCard.pronunciation ?? '—'}
          </Typography>
          <Tooltip title={tt('playWord')}>
            <IconButton
              color="primary"
              aria-label={tt('playWord')}
              onClick={() => speak(currentCard.word, currentCard.languageCode)}
              disabled={!canSpeak}
            >
              <VolumeUpIcon />
            </IconButton>
          </Tooltip>
        </Box>
        <Typography variant="body1" color="text.secondary" sx={wrappingTextSx}>
          {tt('lemma')}: <strong>{currentCard.lemma}</strong>
        </Typography>
        {currentCard.grammar && (
          <Typography variant="body2" color="text.secondary" sx={wrappingTextSx}>
            {currentCard.grammar}
          </Typography>
        )}
        {currentCard.translation && (
          <Typography variant="h5" className="font-semibold tracking-tight" sx={wrappingTextSx}>
            {currentCard.translation}
          </Typography>
        )}
        {currentCard.notes && (
          <Card variant="outlined" sx={{ borderStyle: 'dotted' }}>
            <CardContent>
              <Typography variant="subtitle2" color="text.secondary">
                {tt('notes')}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                className="mt-1"
                dir={cardContentDirection}
                sx={{
                  ...wrappingTextSx,
                  textAlign: 'start',
                }}
              >
                {currentCard.notes}
              </Typography>
            </CardContent>
          </Card>
        )}
        <Card variant="outlined" sx={{ borderStyle: 'dashed' }}>
          <CardContent>
            <Stack direction="row" spacing={1} alignItems="center">
              <HistoryEduIcon color="secondary" />
              <Typography variant="subtitle2">{tt('example')}</Typography>
              <Tooltip title={tt('playExample')}>
                <span>
                  <IconButton
                    size="small"
                    color="secondary"
                    aria-label={tt('playExample')}
                    onClick={() =>
                      speak(currentCard.example ?? undefined, currentCard.languageCode)
                    }
                    disabled={!canSpeak || !currentCard.example}
                  >
                    <VolumeUpIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
            <Typography
              variant="body1"
              className="mt-2 font-semibold text-white"
              dir={exampleDirection}
              sx={{
                ...wrappingTextSx,
                textAlign: 'start',
              }}
            >
              {currentCard.example ?? tt('noExample')}
            </Typography>
          </CardContent>
        </Card>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="stretch">
          <Button
            fullWidth
            variant="outlined"
            color="secondary"
            startIcon={<SwipeLeftIcon />}
            onClick={() => handleOutcome('RETRY')}
            disabled={reviewMutation.isPending}
            sx={{ borderStyle: 'dashed' }}
          >
            {tt('retryLater')}
          </Button>
          <Button
            fullWidth
            variant="outlined"
            color="success"
            onClick={() => handleOutcome('SKIP')}
            disabled={reviewMutation.isPending}
          >
            {tt('easyPass')}
          </Button>
          <Button
            fullWidth
            variant="contained"
            color="primary"
            endIcon={<SwipeRightIcon />}
            onClick={() => handleOutcome('PASS')}
            disabled={reviewMutation.isPending}
          >
            {tt('passSchedule')}
          </Button>
        </Stack>
      </Stack>
    )
  }

  return (
    <Box className="relative min-h-screen text-slate-100" dir={uiDirection}>
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity={toast.severity}
          onClose={() => setToast((t) => ({ ...t, open: false }))}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {toast.message}
        </Alert>
      </Snackbar>

      <Box className="absolute inset-0 -z-10 opacity-80">
        <Box className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0a1628cc] to-[#050b14]" />
      </Box>

      <AppBar position="sticky" elevation={0}>
        {isSmallScreen ? (
          <>
            <Toolbar
              className="mx-auto w-full max-w-6xl"
              sx={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 1,
                py: 1,
              }}
            >
              <Avatar
                src="/word_ladder_logo.svg"
                alt="Word Ladder"
                sx={{ width: 28, height: 28 }}
              />
              <Typography
                variant="h6"
                className="font-bold tracking-tight"
                sx={{ flexGrow: 1, minWidth: 0 }}
              >
                {tt('appTitle')}
              </Typography>
              <IconButton
                color="inherit"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                edge={isRtl ? 'start' : 'end'}
              >
                <MenuIcon />
              </IconButton>
            </Toolbar>
            <Drawer anchor={isRtl ? 'left' : 'right'} open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)}>
              <Box
                sx={{
                  width: 'min(82vw, 320px)',
                  minHeight: '100%',
                  px: 2,
                  py: 2.5,
                  background:
                    'linear-gradient(160deg, rgba(12, 20, 36, 0.98), rgba(8, 15, 28, 0.98))',
                }}
              >
                <Stack spacing={2}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Avatar
                      src="/word_ladder_logo.svg"
                      alt="Word Ladder"
                      sx={{ width: 28, height: 28 }}
                    />
                    <Typography variant="h6" className="font-bold tracking-tight">
                      {tt('appTitle')}
                    </Typography>
                  </Stack>
                  <Divider light />
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Button
                      size="small"
                      variant={activePage === 'study' ? 'contained' : 'outlined'}
                      onClick={() => navigatePage('study')}
                      startIcon={<SchoolIcon fontSize="small" />}
                    >
                      {tt('menuStudy')}
                    </Button>
                    <Button
                      size="small"
                      variant={activePage === 'quiz' ? 'contained' : 'outlined'}
                      onClick={() => navigatePage('quiz')}
                      startIcon={<QuizIcon fontSize="small" />}
                    >
                      {tt('menuQuiz')}
                    </Button>
                    <Button
                      size="small"
                      variant={activePage === 'conversation' ? 'contained' : 'outlined'}
                      onClick={() => navigatePage('conversation')}
                      startIcon={<ForumIcon fontSize="small" />}
                    >
                      {tt('menuConversation')}
                    </Button>
                    <Button
                      size="small"
                      variant={activePage === 'writing' ? 'contained' : 'outlined'}
                      onClick={() => navigatePage('writing')}
                      startIcon={<AutoFixHighIcon fontSize="small" />}
                    >
                      {tt('menuWritingReview')}
                    </Button>
                    <Button
                      size="small"
                      variant={activePage === 'profile' ? 'contained' : 'outlined'}
                      onClick={() => navigatePage('profile')}
                      startIcon={<PersonIcon fontSize="small" />}
                    >
                      {tt('menuProfile')}
                    </Button>
                    <Button
                      size="small"
                      variant={activePage === 'settings' ? 'contained' : 'outlined'}
                      onClick={() => navigatePage('settings')}
                      startIcon={<SettingsIcon fontSize="small" />}
                    >
                      {tt('menuSettings')}
                    </Button>
                  </Stack>
                  {studyData?.isGuest ? (
                    <Stack spacing={1.25}>
                      <Chip size="small" label={guestChipLabel} sx={headerChipSx} />
                      <Button
                        color="inherit"
                        variant="outlined"
                        onClick={() => {
                          setMobileMenuOpen(false)
                          openLoginModal()
                        }}
                        startIcon={<LoginIcon fontSize="small" />}
                      >
                        {tt('loginRegister')}
                      </Button>
                    </Stack>
                  ) : (
                    <Stack spacing={1.25}>
                      <Chip size="small" label={displayName} sx={headerChipSx} />
                      <Button
                        color="inherit"
                        variant="outlined"
                        onClick={() => {
                          setMobileMenuOpen(false)
                          handleLogout()
                        }}
                        startIcon={<LogoutIcon fontSize="small" />}
                      >
                        {tt('logout')}
                      </Button>
                    </Stack>
                  )}
                  <FormControl size="small" fullWidth>
                    <InputLabel id="lang-select-label">{tt('language')}</InputLabel>
                    <Select
                      labelId="lang-select-label"
                      label={tt('language')}
                      value={language}
                      onChange={(event) => setLanguage(event.target.value as any)}
                    >
                      {LANG_OPTIONS.map((lang) => (
                        <MenuItem key={lang.code} value={lang.code}>
                          {lang.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" fullWidth>
                    <InputLabel id="learning-lang-select-label">
                      {tt('learningLanguage')}
                    </InputLabel>
                    <Select
                      labelId="learning-lang-select-label"
                      label={tt('learningLanguage')}
                      value={learningLang}
                      onChange={(event) => setLearningLang(event.target.value as any)}
                    >
                      {availableLearningLanguages.map((lang) => (
                        <MenuItem key={lang.code} value={lang.code}>
                          {lang.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <Box sx={{ display: 'flex', justifyContent: isRtl ? 'flex-end' : 'flex-start' }}>
                    {statusChip}
                  </Box>
                </Stack>
              </Box>
            </Drawer>
          </>
        ) : (
          <Toolbar
            className="mx-auto w-full max-w-6xl"
            sx={{
              display: 'flex',
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 1.5,
              py: 1,
            }}
          >
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{ minWidth: 0, flexShrink: 0 }}
            >
              <Avatar
                src="/word_ladder_logo.svg"
                alt="Word Ladder"
                sx={{ width: 28, height: 28 }}
              />
              <Typography
                variant="h6"
                className="font-bold tracking-tight"
                sx={{ minWidth: 0, cursor: 'pointer' }}
                onClick={() => navigatePage('study')}
              >
                {tt('appTitle')}
              </Typography>
            </Stack>

            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{ minWidth: 0 }}
            >
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                sx={{ minWidth: 0 }}
              >
                <FormControl size="small" sx={{ minWidth: 130 }}>
                  <InputLabel id="lang-select-label">{tt('language')}</InputLabel>
                  <Select
                    labelId="lang-select-label"
                    label={tt('language')}
                    value={language}
                    onChange={(event) => setLanguage(event.target.value as any)}
                  >
                    {LANG_OPTIONS.map((lang) => (
                      <MenuItem key={lang.code} value={lang.code}>
                        {lang.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel id="learning-lang-select-label">{tt('learningLanguage')}</InputLabel>
                  <Select
                    labelId="learning-lang-select-label"
                    label={tt('learningLanguage')}
                    value={learningLang}
                    onChange={(event) => setLearningLang(event.target.value as any)}
                  >
                    {availableLearningLanguages.map((lang) => (
                      <MenuItem key={lang.code} value={lang.code}>
                        {lang.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Stack>

              <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>{statusChip}</Box>
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                sx={{ minWidth: 0 }}
              >
                {studyData?.isGuest ? (
                  <Button color="inherit" variant="outlined" startIcon={<LoginIcon />} onClick={openLoginModal}>
                    {tt('loginRegister')}
                  </Button>
                ) : (
                  <IconButton
                    color="inherit"
                    onClick={openAccountMenu}
                    aria-label="Open account menu"
                    sx={{ p: 0.5 }}
                  >
                    <AccountCircleIcon sx={{ fontSize: 32 }} />
                  </IconButton>
                )}
              </Stack>
            </Stack>
          </Toolbar>
        )}
      </AppBar>
      <Menu
        anchorEl={accountMenuAnchorEl}
        open={accountMenuOpen}
        onClose={closeAccountMenu}
        transformOrigin={{ horizontal: accountMenuHorizontal, vertical: 'top' }}
        anchorOrigin={{ horizontal: accountMenuHorizontal, vertical: 'bottom' }}
      >
        <MenuItem disabled>
          <ListItemIcon>
            <AccountCircleIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary={studyData?.isGuest ? tt('guestChip') : displayName}
            secondary={studyData?.isGuest ? tt('loginAsGuest') : tt('loginAs')}
          />
        </MenuItem>
        <Divider />
        <MenuItem onClick={() => navigatePage('study')}>
          <ListItemIcon>
            <SchoolIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{tt('menuStudy')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => navigatePage('quiz')}>
          <ListItemIcon>
            <QuizIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{tt('menuQuiz')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => navigatePage('conversation')}>
          <ListItemIcon>
            <ForumIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{tt('menuConversation')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => navigatePage('writing')}>
          <ListItemIcon>
            <AutoFixHighIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{tt('menuWritingReview')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => navigatePage('profile')}>
          <ListItemIcon>
            <PersonIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{tt('menuProfile')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => navigatePage('settings')}>
          <ListItemIcon>
            <SettingsIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{tt('menuSettings')}</ListItemText>
        </MenuItem>
        {studyData?.isGuest ? (
          <MenuItem
            onClick={() => {
              closeAccountMenu()
              openLoginModal()
            }}
          >
            <ListItemIcon>
              <LoginIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{tt('loginRegister')}</ListItemText>
          </MenuItem>
        ) : (
          <MenuItem
            onClick={() => {
              closeAccountMenu()
              handleLogout()
            }}
          >
            <ListItemIcon>
              <LogoutIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{tt('logout')}</ListItemText>
          </MenuItem>
        )}
      </Menu>

      <Container maxWidth="lg" className="py-10">
        {(verifyMessage || verifyError) && (
          <Box mb={2}>
            <Alert
              severity={verifyError ? 'error' : 'success'}
              onClose={() => {
                setVerifyMessage(null)
                setVerifyError(null)
              }}
              closeText={tt('close')}
            >
              {verifyError ?? verifyMessage}
            </Alert>
          </Box>
        )}
        <Grid container spacing={3} alignItems="stretch">
          {activePage === 'quiz' && (
            <Grid item xs={12}>
              {studyData?.isGuest ? (
                <Card>
                  <CardContent className="space-y-3">
                    <Typography variant="h5" className="font-bold tracking-tight">
                      {tt('quizTitle')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {tt('quizSignInBody')}
                    </Typography>
                    <Button variant="contained" color="primary" startIcon={<LoginIcon />} onClick={openLoginModal}>
                      {tt('loginRegister')}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <QuizPage
                  userId={userId!}
                  availableLevels={availableLevels}
                  defaultLevel={level}
                  learningLang={learningLang}
                  uiLang={language}
                  timezone={userTimezone}
                  setId={selectedSetId || undefined}
                  deckVocabularyIds={deck.map((card) => card.id)}
                />
              )}
            </Grid>
          )}

          {activePage === 'conversation' && (
            <Grid item xs={12}>
              {studyData?.isGuest ? (
                <Card>
                  <CardContent className="space-y-3">
                    <Typography variant="h5" className="font-bold tracking-tight">
                      {tt('conversationTitle')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {tt('conversationSignInBody')}
                    </Typography>
                    <Button
                      variant="contained"
                      color="primary"
                      startIcon={<LoginIcon />}
                      onClick={openLoginModal}
                    >
                      {tt('loginRegister')}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <ConversationPage
                  userId={userId!}
                  level={level}
                  learningLang={learningLang}
                  learningLangLabel={activeLearningLanguageLabel}
                  deckWords={deck.map((card) => card.word)}
                  uiLang={language}
                  aiTokens={stats?.aiTokens}
                  onConversationUsed={() => {
                    if (!userId || userId.startsWith('g-')) return
                    void getStats(userId, userTimezone)
                      .then(setStats)
                      .catch(() => undefined)
                  }}
                  tt={tt}
                />
              )}
            </Grid>
          )}

          {activePage === 'writing' && (
            <Grid item xs={12}>
              {studyData?.isGuest ? (
                <Card>
                  <CardContent className="space-y-3">
                    <Typography variant="h5" className="font-bold tracking-tight">
                      {tt('writingReviewTitle')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {tt('writingReviewSignInBody')}
                    </Typography>
                    <Button
                      variant="contained"
                      color="primary"
                      startIcon={<LoginIcon />}
                      onClick={openLoginModal}
                    >
                      {tt('loginRegister')}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <WritingReviewPage
                  userId={userId!}
                  uiLang={language}
                  aiTokens={stats?.aiTokens}
                  onReviewUsed={() => {
                    if (!userId || userId.startsWith('g-')) return
                    void getStats(userId, userTimezone)
                      .then(setStats)
                      .catch(() => undefined)
                  }}
                  tt={tt}
                />
              )}
            </Grid>
          )}

          {activePage === 'study' && (
            <Grid item xs={12} md={7}>
            <Card
              sx={{
                transform:
                  swipe === 'left'
                    ? 'rotate(-2deg) translateX(-14px)'
                    : swipe === 'right'
                      ? 'rotate(2deg) translateX(14px)'
                      : 'none',
                transition: 'transform 220ms ease, box-shadow 220ms ease',
              }}
            >
              <CardContent className="space-y-3">
                <Stack direction="row" alignItems="center" justifyContent="space-between">
                  <Typography variant="subtitle2" color="text.secondary">
                    {deck.length} {tt('cardsQueuedLabel')}
                  </Typography>
                  <Tooltip title={tt('offlineReady')}>
                    <Chip
                      icon={<CloudOutlinedIcon />}
                      label={tt('offlineReady')}
                      color="secondary"
                      variant="outlined"
                    />
                  </Tooltip>
                </Stack>
                {studyData?.registrationRequired && (
                  <Card variant="outlined" sx={{ borderColor: '#f97316' }}>
                    <CardContent>
                      <Typography variant="subtitle2" color="warning.main">
                        {tt('guestLimitTitle')}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {studyData.registrationReason ?? tt('guestLimitBody')}
                      </Typography>
                      <Stack direction="row" spacing={1} mt={2}>
                        <Button
                          size="small"
                          variant="contained"
                          onClick={() => {
                            openLoginModal()
                          }}
                        >
                          {tt('loginRegister')}
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => setShowRegistrationPrompt(false)}
                        >
                          {tt('close')}
                        </Button>
                      </Stack>
                    </CardContent>
                  </Card>
                )}
                {renderCard()}
              </CardContent>
            </Card>

            <Box className="mt-4 grid gap-3 md:grid-cols-3">
              {heroStats.map((stat) => (
                <Card key={stat.label}>
                  <CardContent>
                    <Typography variant="subtitle2" color="text.secondary">
                      {stat.label}
                    </Typography>
                    <Typography variant="h5" className="font-bold">
                      {stat.value}
                    </Typography>
                  </CardContent>
                </Card>
              ))}
            </Box>
            </Grid>
          )}

          {activePage !== 'quiz' && activePage !== 'conversation' && activePage !== 'writing' && (
            <Grid item xs={12} md={activePage === 'study' ? 5 : 8}>
            <Stack gap={2}>
              {activePage === 'profile' &&
                (studyData?.isGuest ? (
                  <>
                    <Typography variant="h5" className="font-bold tracking-tight">
                      Profile
                    </Typography>
                    <Card>
                      <CardContent className="space-y-3">
                        <Typography variant="body2" color="text.secondary">
                          Sign in to view and edit your profile.
                        </Typography>
                        <Button variant="contained" color="primary" onClick={openLoginModal}>
                          {tt('loginRegister')}
                        </Button>
                      </CardContent>
                    </Card>
                  </>
                ) : (
                  <>
                    <Typography variant="h5" className="font-bold tracking-tight">
                      Profile
                    </Typography>
                    <Card>
                      <CardContent className="space-y-3">
                        <TextField
                          fullWidth
                          label={tt('displayName')}
                          value={username}
                          onChange={(event) => setUsername(event.target.value)}
                          helperText={tt('displayNameHelper')}
                        />
                        <Stack spacing={0.5}>
                          <Typography variant="caption" color="text.secondary">
                            User ID
                          </Typography>
                          <Typography variant="body2" sx={wrappingTextSx}>
                            {userId}
                          </Typography>
                        </Stack>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Chip label={`Name: ${displayName}`} variant="outlined" />
                          <Chip
                            label={`Learning language: ${learningLang.toUpperCase()}`}
                            variant="outlined"
                          />
                        </Stack>
                        {stats ? (
                          <Card variant="outlined">
                            <CardContent className="space-y-2">
                              <Typography variant="subtitle2">AI wallet</Typography>
                              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                                <Chip color="primary" label={`AI tokens: ${stats.aiTokens}`} />
                                <Chip
                                  variant="outlined"
                                  label={`Activity points: ${stats.activityPoints}`}
                                />
                              </Stack>
                              <Typography variant="caption" color="text.secondary">
                                Next bonus: {stats.pointsToNextBonus} points to reach{' '}
                                {stats.nextBonusAtPoints} (+{stats.bonusTokensPerCycle} tokens every{' '}
                                {stats.pointsPerBonusCycle} points)
                              </Typography>
                            </CardContent>
                          </Card>
                        ) : null}
                      </CardContent>
                    </Card>
                  </>
                ))}

              {activePage === 'settings' &&
                (studyData?.isGuest ? (
                  <>
                    <Typography variant="h5" className="font-bold tracking-tight">
                      Settings
                    </Typography>
                    <Card>
                      <CardContent className="space-y-3">
                        <Stack direction="row" spacing={1} alignItems="center">
                          <ScheduleIcon color="secondary" />
                          <Typography variant="h6">{tt('studySettings')}</Typography>
                        </Stack>
                        <Typography variant="body2" color="text.secondary">
                          {tt('signInToPersonalize')}
                        </Typography>
                        <Button variant="contained" color="primary" onClick={openLoginModal}>
                          {tt('registerLogin')}
                        </Button>
                        {featuredSets.length > 0 && (
                          <Stack spacing={1}>
                            <Typography variant="subtitle2">Featured decks</Typography>
                            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                              <Chip
                                label="All cards"
                                color={selectedSetId ? 'default' : 'primary'}
                                variant={selectedSetId ? 'outlined' : 'filled'}
                                onClick={() => applyFeaturedSet(undefined)}
                              />
                              {featuredSets.map((set) => (
                                <Chip
                                  key={set.id}
                                  label={`${set.name} (${set.itemCount})`}
                                  color={selectedSetId === set.id ? 'primary' : 'default'}
                                  variant={selectedSetId === set.id ? 'filled' : 'outlined'}
                                  onClick={() => applyFeaturedSet(set)}
                                />
                              ))}
                            </Stack>
                          </Stack>
                        )}
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="space-y-2">
                        <Typography variant="h6">{tt('quickAccess')}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {tt('quickAccessBody')}
                        </Typography>
                        <Button size="small" onClick={openLoginModal}>
                          {tt('createAccount')}
                        </Button>
                      </CardContent>
                    </Card>
                  </>
                ) : (
                  <>
                    <Typography variant="h5" className="font-bold tracking-tight">
                      Settings
                    </Typography>
                    <Card>
                      <CardContent className="space-y-3">
                        <Stack direction="row" spacing={1} alignItems="center">
                          <ScheduleIcon color="secondary" />
                          <Typography variant="h6">{tt('studySettings')}</Typography>
                        </Stack>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                          <FormControl fullWidth>
                            <InputLabel id="level-select-label">{tt('level')}</InputLabel>
                            <Select
                              labelId="level-select-label"
                              value={level}
                              label={tt('level')}
                              onChange={(event) => setLevel(event.target.value as typeof level)}
                            >
                              {availableLevels.map((lvl) => (
                                <MenuItem key={lvl} value={lvl}>
                                  {lvl}
                                </MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                          <TextField
                            fullWidth
                            type="number"
                            label={tt('wordsPerDay')}
                            value={dailyWords}
                            onChange={(event) => {
                              const next = Number(event.target.value || dailyWords)
                              setDailyWords(Math.min(maxDailyWordsAllowed, Math.max(1, next)))
                            }}
                            inputProps={{ min: 1, max: maxDailyWordsAllowed }}
                          />
                        </Stack>
                        <TextField
                          fullWidth
                          type="number"
                          label="Weekly review goal"
                          value={weeklyReviewGoal}
                          onChange={(event) => {
                            const next = Number(event.target.value || weeklyReviewGoal)
                            setWeeklyReviewGoal(Math.min(1400, Math.max(1, next)))
                          }}
                          inputProps={{ min: 1, max: 1400 }}
                          helperText="Target number of review actions to complete each week."
                        />
                        {featuredSets.length > 0 && (
                          <Stack spacing={1}>
                            <Typography variant="subtitle2">Featured decks</Typography>
                            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                              <Chip
                                label="All cards"
                                color={selectedSetId ? 'default' : 'primary'}
                                variant={selectedSetId ? 'outlined' : 'filled'}
                                onClick={() => applyFeaturedSet(undefined)}
                              />
                              {featuredSets.map((set) => (
                                <Chip
                                  key={set.id}
                                  label={`${set.name} (${set.itemCount})`}
                                  color={selectedSetId === set.id ? 'primary' : 'default'}
                                  variant={selectedSetId === set.id ? 'filled' : 'outlined'}
                                  onClick={() => applyFeaturedSet(set)}
                                />
                              ))}
                            </Stack>
                            {selectedFeaturedSet && (
                              <Typography variant="caption" color="text.secondary">
                                {selectedFeaturedSet.description?.trim() ||
                                  `${selectedFeaturedSet.languageCode.toUpperCase()}${selectedFeaturedSet.levelHint ? ` • ${selectedFeaturedSet.levelHint}` : ''}`}
                              </Typography>
                            )}
                          </Stack>
                        )}
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Button
                            variant="contained"
                            onClick={() => {
                              if (dailyWords > maxDailyWordsAllowed) {
                                setToast({
                                  open: true,
                                  message: tt('dailyWordsLimitError'),
                                  severity: 'warning',
                                })
                                return
                              }
                              saveSettingsMutation.mutate()
                            }}
                            disabled={saveSettingsMutation.isPending || settingsLoading}
                          >
                            {saveSettingsMutation.isPending ? tt('saving') : tt('saveSettings')}
                          </Button>
                          {(saveSettingsMutation.isSuccess || settingsLoading) && (
                            <Typography variant="caption" color="text.secondary">
                              {settingsLoading ? tt('loadingSettings') : tt('saved')}
                            </Typography>
                          )}
                        </Stack>
                        <Divider light />
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Chip label={tt('featureSpaced')} variant="outlined" />
                          <Chip label={tt('featureSwipe')} variant="outlined" />
                          <Chip label={tt('featureSync')} color="secondary" variant="outlined" />
                        </Stack>
                      </CardContent>
                    </Card>
                  </>
                ))}

              {activePage === 'study' && (
                <Card>
                  <CardContent className="space-y-2">
                    <Stack direction="row" spacing={1} alignItems="center">
                      <TravelExploreIcon color="primary" />
                      <Typography variant="h6">{tt('semanticSearchTitle')}</Typography>
                    </Stack>
                    <TextField
                      fullWidth
                      size="small"
                      label={tt('semanticSearchInputLabel')}
                      value={semanticSearchInput}
                      onChange={(event) => setSemanticSearchInput(event.target.value)}
                      placeholder={tt('semanticSearchInputPlaceholder')}
                    />
                    {semanticSearchInput.trim().length > 0 &&
                      semanticSearchInput.trim().length < 2 && (
                        <Typography variant="caption" color="text.secondary">
                          {tt('semanticSearchHintMinChars')}
                        </Typography>
                      )}
                    {semanticSearchQuery.isFetching && (
                      <Typography variant="caption" color="text.secondary">
                        {tt('semanticSearchLoading')}
                      </Typography>
                    )}
                    {semanticSearchQuery.isError && (
                      <Typography variant="caption" color="error.main">
                        {extractError(semanticSearchQuery.error)}
                      </Typography>
                    )}
                    {semanticSearchEnabled && semanticSearchQuery.data && (
                      <Stack spacing={1}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Chip
                            size="small"
                            label={
                              semanticSearchQuery.data.usedSemantic
                                ? tt('semanticSearchSourceHybrid')
                                : tt('semanticSearchSourceKeyword')
                            }
                            variant="outlined"
                            color={semanticSearchQuery.data.usedSemantic ? 'success' : 'default'}
                          />
                          <Typography variant="caption" color="text.secondary">
                            {semanticSearchQuery.data.items.length} {tt('semanticSearchResultsCount')}
                          </Typography>
                        </Stack>
                        {semanticSearchQuery.data.items.length ? (
                          semanticSearchQuery.data.items.map((item) => (
                            <Stack
                              key={item.id}
                              direction={{ xs: 'column', sm: 'row' }}
                              alignItems={{ xs: 'flex-start', sm: 'center' }}
                              justifyContent="space-between"
                              spacing={1}
                            >
                              <Stack sx={{ minWidth: 0 }}>
                                <Typography variant="body2" sx={wrappingTextSx}>
                                  {item.word}
                                  {item.translation ? ` — ${item.translation}` : ''}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={wrappingTextSx}>
                                  {item.level} · {item.pos} · {tt('semanticSearchScoreLabel')} {Math.round(item.matchScore * 100)}%
                                </Typography>
                              </Stack>
                              <Chip
                                size="small"
                                label={
                                  item.matchSource === 'semantic'
                                    ? tt('semanticSearchSourceSemantic')
                                    : item.matchSource === 'hybrid'
                                      ? tt('semanticSearchSourceHybrid')
                                      : tt('semanticSearchSourceKeyword')
                                }
                                variant="outlined"
                              />
                            </Stack>
                          ))
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            {tt('semanticSearchNoResults')}
                          </Typography>
                        )}
                      </Stack>
                    )}
                  </CardContent>
                </Card>
              )}

              {activePage === 'study' && (
                <Card>
                <CardContent className="space-y-2">
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <Typography variant="h6">{tt('reviewQueue')}</Typography>
                    <ArrowForwardIcon color="primary" />
                  </Stack>
                  {studyData?.due?.length ? (
                    <Stack spacing={1}>
                      {studyData.due.slice(0, 4).map((card) => (
                        <Stack
                          key={card.id}
                          direction={{ xs: 'column', sm: 'row' }}
                          alignItems={{ xs: 'flex-start', sm: 'center' }}
                          spacing={1}
                          justifyContent="space-between"
                        >
                          <Typography variant="body2" sx={{ ...wrappingTextSx, width: '100%' }}>
                            {card.word}
                          </Typography>
                          <Chip
                            size="small"
                            label={card.pos}
                            variant="outlined"
                            sx={{ flexShrink: 0 }}
                          />
                        </Stack>
                      ))}
                      {studyData.due.length > 4 && (
                        <Typography variant="caption" color="text.secondary">
                          +{studyData.due.length - 4} {tt('moreDue')}
                        </Typography>
                      )}
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      {tt('noDueCards')}
                    </Typography>
                  )}
                </CardContent>
                </Card>
              )}

              {activePage === 'study' && stats && !studyData?.isGuest && (
                <Card>
                  <CardContent className="space-y-2">
                    <Stack direction="row" spacing={1} alignItems="center">
                      <VerifiedIcon color="success" />
                      <Typography variant="h6">Milestones</Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Longest streak: {stats.longestStreak} day
                      {stats.longestStreak === 1 ? '' : 's'} • Active days this week:{' '}
                      {stats.activeDaysThisWeek}
                    </Typography>
                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                      {stats.badges.map((badge) => (
                        <Chip
                          key={badge.key}
                          color={badge.earned ? 'success' : 'default'}
                          variant={badge.earned ? 'filled' : 'outlined'}
                          label={`${badge.title} (${badge.progress}/${badge.target})`}
                        />
                      ))}
                    </Stack>
                  </CardContent>
                </Card>
              )}

              {activePage === 'study' && (
                <Card>
                <CardContent className="space-y-2">
                  <Stack direction="row" spacing={1} alignItems="center">
                    <ReplayIcon color="info" />
                    <Typography variant="h6">{tt('howItWorks')}</Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {tt('howItWorksBody1')} {tt('howItWorksBody2')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {tt('offlineReady')}
                  </Typography>
                  {health && (
                    <Typography variant="caption" color="text.secondary">
                      {tt('apiHeartbeat')} {Math.round(health.uptime)}s · {health.status}
                    </Typography>
                  )}
                </CardContent>
                </Card>
              )}
            </Stack>
          </Grid>
          )}
        </Grid>
      </Container>

      <Dialog
        open={showRegistrationPrompt}
        onClose={() => setShowRegistrationPrompt(false)}
        aria-labelledby="registration-required-title"
      >
        <DialogTitle>{tt('moreWords')}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body1" gutterBottom>
            {studyData?.registrationReason ?? tt('moreWordsBody')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {tt('signInToPersonalize')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowRegistrationPrompt(false)}>{tt('maybeLater')}</Button>
          <Button
            variant="contained"
            color="primary"
            onClick={() => {
              openLoginModal()
            }}
          >
            {tt('registerLogin')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={showAuthModal} onClose={() => setShowAuthModal(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{tt('welcome')}</DialogTitle>
        <Tabs
          value={authTab}
          onChange={(_, value) => {
            setAuthTab(value)
            setAuthError(null)
          }}
          aria-label="auth tabs"
          variant="fullWidth"
        >
          <Tab label={tt('tabLogin')} value="login" />
          <Tab label={tt('tabRegister')} value="register" />
        </Tabs>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            <Stack spacing={1.25}>
              <Typography variant="subtitle2">{tt('continueWithGoogle')}</Typography>
              {googleSignInEnabled ? (
                <Box sx={{ width: '100%' }}>
                  <Box
                    ref={googleButtonRef}
                    sx={{
                      width: '100%',
                      minHeight: 42,
                      display: 'flex',
                      justifyContent: 'center',
                      '& > div': {
                        width: '100% !important',
                      },
                    }}
                  />
                  {googleButtonStatus === 'loading' && (
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
                      <CircularProgress size={16} />
                      <Typography variant="caption" color="text.secondary">
                        {tt('loading')}
                      </Typography>
                    </Stack>
                  )}
                  {googleButtonStatus === 'error' && (
                    <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                      {tt('googleLoginFailed')}
                    </Typography>
                  )}
                </Box>
              ) : (
                <Typography variant="caption" color="text.secondary">
                  {tt('googleUnavailable')}
                </Typography>
              )}
            </Stack>

            <Divider>{tt('orUseEmail')}</Divider>

            {authTab === 'register' && (
              <Stack spacing={2}>
                <TextField
                  label={tt('firstName')}
                  value={authFields.firstName}
                  onChange={(e) => setAuthFields((s) => ({ ...s, firstName: e.target.value }))}
                  required
                  autoComplete="given-name"
                />
                <TextField
                  label={tt('lastName')}
                  value={authFields.lastName}
                  onChange={(e) => setAuthFields((s) => ({ ...s, lastName: e.target.value }))}
                  required
                  autoComplete="family-name"
                />
                <FormControl fullWidth>
                  <InputLabel id="register-level-label">{tt('level')}</InputLabel>
                  <Select
                    labelId="register-level-label"
                    label={tt('level')}
                    value={authFields.level}
                    onChange={(e) => setAuthFields((s) => ({ ...s, level: e.target.value }))}
                  >
                    {availableLevels.map((lvl) => (
                      <MenuItem key={lvl} value={lvl}>
                        {lvl}
                      </MenuItem>
                    ))}
                  </Select>
                  <FormHelperText>{tt('optionalStartLevel')}</FormHelperText>
                </FormControl>
              </Stack>
            )}

            <Stack spacing={2}>
              <TextField
                label={tt('email')}
                type="email"
                value={authFields.email}
                onChange={(e) => setAuthFields((s) => ({ ...s, email: e.target.value }))}
                required
                autoComplete={authTab === 'login' ? 'username' : 'email'}
              />
              <TextField
                label={tt('password')}
                type="password"
                value={authFields.password}
                onChange={(e) => setAuthFields((s) => ({ ...s, password: e.target.value }))}
                required
                autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                helperText={
                  authTab === 'login' ? tt('passwordHelperLogin') : tt('passwordHelperRegister')
                }
              />
              {authTab === 'login' && (
                <Button
                  size="small"
                  variant="text"
                  onClick={() => {
                    setForgotOpen(true)
                    setForgotEmail(authFields.email)
                  }}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  {tt('forgotPassword')}
                </Button>
              )}
              <Typography variant="caption" color="text.secondary">
                {tt('installingPwa')}
              </Typography>
              {authError && (
                <Typography variant="body2" color="error">
                  {authError}
                </Typography>
              )}
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowAuthModal(false)}>{tt('cancel')}</Button>
          <Button
            variant="contained"
            disabled={authLoading}
            onClick={() => {
              void handleAuthSubmit()
            }}
          >
            {authTab === 'login' ? tt('submitLogin') : tt('submitRegister')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={forgotOpen} onClose={() => setForgotOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{tt('resetPassword')}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {tt('resetInfo')}
          </Typography>
          <TextField
            fullWidth
            type="email"
            label={tt('email')}
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            sx={{ mt: 1 }}
          />
          {(forgotMessage || forgotError) && (
            <Typography
              variant="body2"
              color={forgotError ? 'error' : 'success.main'}
              sx={{ mt: 1 }}
            >
              {forgotError ?? forgotMessage}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setForgotOpen(false)}>{tt('cancel')}</Button>
          <Button
            variant="contained"
            disabled={forgotLoading}
            onClick={async () => {
              setForgotLoading(true)
              setForgotError(null)
              setForgotMessage(null)
              try {
                const res = await forgotPassword(forgotEmail)
                setForgotMessage(res.message ?? tt('resetEmailSent'))
              } catch (error) {
                setForgotError(extractError(error))
              } finally {
                setForgotLoading(false)
              }
            }}
          >
            {forgotLoading ? tt('loading') : tt('confirm')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!resetToken} onClose={() => setResetToken(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{tt('resetPassword')}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {tt('newPassword')}
          </Typography>
          <TextField
            fullWidth
            type="password"
            label={tt('newPassword')}
            value={resetPasswordValue}
            onChange={(e) => setResetPasswordValue(e.target.value)}
          />
          {(resetMessage || resetError) && (
            <Typography
              variant="body2"
              color={resetError ? 'error' : 'success.main'}
              sx={{ mt: 1 }}
            >
              {resetError ?? resetMessage}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetToken(null)}>{tt('cancel')}</Button>
          <Button
            variant="contained"
            disabled={resetLoading || !resetPasswordValue}
            onClick={async () => {
              if (!resetToken) return
              setResetLoading(true)
              setResetError(null)
              setResetMessage(null)
              try {
                const res = await resetPassword(resetToken, resetPasswordValue)
                setResetMessage(res.message ?? 'Password updated.')
                setTimeout(() => {
                  setResetToken(null)
                  setResetPasswordValue('')
                }, 1200)
              } catch (error) {
                setResetError(extractError(error))
              } finally {
                setResetLoading(false)
              }
            }}
          >
            {resetLoading ? tt('loading') : tt('confirm')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default App
