import { useCallback, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControl,
  FormHelperText,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CEFRLevel } from '../../api/vocabulary'
import {
  finishQuiz,
  getQuizAttempt,
  getQuizHistory,
  getQuizLimit,
  startQuiz,
  type QuizAttemptDetails,
  type QuizMode,
  type StartQuizResponse,
} from '../../api/quiz'
import { t, type SupportedLanguage } from '../../i18n'

type Props = {
  userId: string
  availableLevels: CEFRLevel[]
  defaultLevel: CEFRLevel
  learningLang: string
  uiLang: string
  timezone: string
  setId?: string
  deckVocabularyIds?: string[]
}

const QUIZ_MODES: Array<{ value: QuizMode; needsOptions: boolean }> = [
  { value: 'MCQ_WORD_TO_TRANSLATION', needsOptions: true },
  { value: 'MCQ_TRANSLATION_TO_WORD', needsOptions: true },
  { value: 'TYPE_TRANSLATION', needsOptions: false },
  { value: 'TYPE_WORD', needsOptions: false },
]

type QuizPreset = 'quick' | 'standard' | 'deep'

const QUIZ_PRESETS: Array<{ value: QuizPreset; questionCount: number }> = [
  { value: 'quick', questionCount: 10 },
  { value: 'standard', questionCount: 20 },
  { value: 'deep', questionCount: 30 },
]

const SUPPORTED_LANGUAGE_CODES: SupportedLanguage[] = ['ar', 'en', 'de', 'es', 'fa', 'fr']
const RTL_LANGUAGE_CODES = new Set(['ar', 'fa'])

type TranslationKey = Parameters<typeof t>[1]

function resolveSupportedLanguage(languageCode: string): SupportedLanguage {
  return SUPPORTED_LANGUAGE_CODES.includes(languageCode as SupportedLanguage)
    ? (languageCode as SupportedLanguage)
    : 'en'
}

function getContentDirection(languageCode?: string): 'ltr' | 'rtl' {
  return RTL_LANGUAGE_CODES.has(languageCode?.trim().toLowerCase() ?? '') ? 'rtl' : 'ltr'
}

function getPromptLanguageCode(mode: QuizMode, uiLang: string, learningLang: string) {
  return mode === 'MCQ_TRANSLATION_TO_WORD' || mode === 'TYPE_WORD' ? uiLang : learningLang
}

function getAnswerLanguageCode(mode: QuizMode, uiLang: string, learningLang: string) {
  return mode === 'MCQ_TRANSLATION_TO_WORD' || mode === 'TYPE_WORD' ? learningLang : uiLang
}

function getQuizModeInfo(mode: QuizMode, tt: (key: TranslationKey) => string) {
  switch (mode) {
    case 'MCQ_WORD_TO_TRANSLATION':
      return {
        label: tt('quizModePickTranslationLabel'),
        description: tt('quizModePickTranslationDesc'),
        needsOptions: true,
      }
    case 'MCQ_TRANSLATION_TO_WORD':
      return {
        label: tt('quizModePickWordLabel'),
        description: tt('quizModePickWordDesc'),
        needsOptions: true,
      }
    case 'TYPE_TRANSLATION':
      return {
        label: tt('quizModeTypeTranslationLabel'),
        description: tt('quizModeTypeTranslationDesc'),
        needsOptions: false,
      }
    case 'TYPE_WORD':
      return {
        label: tt('quizModeTypeWordLabel'),
        description: tt('quizModeTypeWordDesc'),
        needsOptions: false,
      }
    default:
      return {
        label: tt('quizModePickTranslationLabel'),
        description: tt('quizModePickTranslationDesc'),
        needsOptions: true,
      }
  }
}

function getQuizPresetLabel(preset: QuizPreset, tt: (key: TranslationKey) => string) {
  switch (preset) {
    case 'quick':
      return tt('quizPresetQuick')
    case 'standard':
      return tt('quizPresetStandard')
    case 'deep':
      return tt('quizPresetDeep')
    default:
      return tt('quizPresetQuick')
  }
}

function getQuizPresetDuration(preset: QuizPreset, tt: (key: TranslationKey) => string) {
  switch (preset) {
    case 'quick':
      return tt('quizPresetQuickDuration')
    case 'standard':
      return tt('quizPresetStandardDuration')
    case 'deep':
      return tt('quizPresetDeepDuration')
    default:
      return tt('quizPresetQuickDuration')
  }
}

export default function QuizPage({
  userId,
  availableLevels,
  defaultLevel,
  learningLang,
  uiLang,
  timezone,
  setId,
  deckVocabularyIds,
}: Props) {
  const queryClient = useQueryClient()
  const resolvedUiLang = useMemo(() => resolveSupportedLanguage(uiLang), [uiLang])
  const tt = useCallback((key: TranslationKey) => t(resolvedUiLang, key), [resolvedUiLang])
  const [level, setLevel] = useState<CEFRLevel>(defaultLevel)
  const [mode, setMode] = useState<QuizMode>('MCQ_WORD_TO_TRANSLATION')
  const [preset, setPreset] = useState<QuizPreset>('quick')
  const [activeAttempt, setActiveAttempt] = useState<StartQuizResponse | null>(null)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [currentAnswer, setCurrentAnswer] = useState('')
  const [answers, setAnswers] = useState<Record<number, { answer: string; responseMs: number }>>({})
  const [result, setResult] = useState<QuizAttemptDetails | null>(null)
  const [loadingAttemptId, setLoadingAttemptId] = useState<string | null>(null)
  const shownAtRef = useRef<number>(Date.now())
  const attemptStartedAtRef = useRef<number | null>(null)

  const limitQuery = useQuery({
    queryKey: ['quiz-limit', userId, timezone],
    queryFn: () => getQuizLimit(userId, timezone),
    enabled: Boolean(userId),
  })

  const historyQuery = useQuery({
    queryKey: ['quiz-history', userId, timezone],
    queryFn: () => getQuizHistory({ userId, timezone, page: 1, limit: 20 }),
    enabled: Boolean(userId),
  })

  const startMutation = useMutation({
    mutationFn: () =>
      startQuiz({
        userId,
        level,
        mode,
        questionCount,
        vocabularyIds: deckVocabularyIds?.length ? deckVocabularyIds : undefined,
        learningLang,
        lang: uiLang,
        timezone,
        setId,
      }),
    onSuccess: (payload) => {
      setResult(null)
      setActiveAttempt(payload)
      setCurrentQuestionIndex(0)
      setCurrentAnswer('')
      setAnswers({})
      shownAtRef.current = Date.now()
      attemptStartedAtRef.current = Date.now()
      queryClient.invalidateQueries({ queryKey: ['quiz-limit', userId, timezone] })
      queryClient.invalidateQueries({ queryKey: ['quiz-history', userId, timezone] })
    },
  })

  const finishMutation = useMutation({
    mutationFn: (payload: {
      attemptId: string
      answers: Array<{ questionIndex: number; answer: string; responseMs: number }>
      durationSec: number
    }) =>
      finishQuiz(payload.attemptId, {
        userId,
        answers: payload.answers,
        durationSec: payload.durationSec,
      }),
    onSuccess: async (payload) => {
      const details = await getQuizAttempt(payload.attemptId, userId)
      setResult(details)
      setActiveAttempt(null)
      setCurrentQuestionIndex(0)
      setCurrentAnswer('')
      setAnswers({})
      attemptStartedAtRef.current = null
      queryClient.invalidateQueries({ queryKey: ['quiz-history', userId, timezone] })
      queryClient.invalidateQueries({ queryKey: ['quiz-limit', userId, timezone] })
    },
  })

  const modeInfo = useMemo(() => getQuizModeInfo(mode, tt), [mode, tt])
  const selectedPreset = useMemo(() => {
    const fallback = QUIZ_PRESETS[0]
    const picked = QUIZ_PRESETS.find((entry) => entry.value === preset) ?? fallback
    return {
      ...picked,
      label: getQuizPresetLabel(picked.value, tt),
      estimatedDuration: getQuizPresetDuration(picked.value, tt),
    }
  }, [preset, tt])
  const questionCount = selectedPreset.questionCount
  const activeMode = activeAttempt?.mode ?? mode
  const promptDirection = useMemo(
    () => getContentDirection(getPromptLanguageCode(activeMode, uiLang, learningLang)),
    [activeMode, uiLang, learningLang],
  )
  const answerDirection = useMemo(
    () => getContentDirection(getAnswerLanguageCode(activeMode, uiLang, learningLang)),
    [activeMode, uiLang, learningLang],
  )
  const resultPromptDirection = useMemo(
    () => getContentDirection(getPromptLanguageCode(result?.mode ?? mode, uiLang, learningLang)),
    [result?.mode, mode, uiLang, learningLang],
  )
  const resultAnswerDirection = useMemo(
    () => getContentDirection(getAnswerLanguageCode(result?.mode ?? mode, uiLang, learningLang)),
    [result?.mode, mode, uiLang, learningLang],
  )
  const normalizedWarning = useMemo(() => {
    if (!activeAttempt?.warning) return null
    if (activeAttempt.warning.includes('Deck words were not quiz-ready')) {
      return tt('quizWarningDeckFallback')
    }
    return activeAttempt.warning
  }, [activeAttempt?.warning, tt])

  const questions = activeAttempt?.questions ?? []
  const currentQuestion = questions[currentQuestionIndex]
  const progress = questions.length
    ? Math.round(((currentQuestionIndex + 1) / questions.length) * 100)
    : 0

  const saveCurrentAnswer = () => {
    if (!currentQuestion) return null
    const responseMs = Math.max(0, Date.now() - shownAtRef.current)
    const payload = {
      questionIndex: currentQuestion.questionIndex,
      answer: currentAnswer.trim(),
      responseMs,
    }
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.questionIndex]: { answer: payload.answer, responseMs },
    }))
    return payload
  }

  const goToNextQuestion = () => {
    const saved = saveCurrentAnswer()
    if (!saved || !activeAttempt) return

    const isLast = currentQuestionIndex >= activeAttempt.questions.length - 1
    if (isLast) {
      const mergedAnswers = {
        ...answers,
        [saved.questionIndex]: {
          answer: saved.answer,
          responseMs: saved.responseMs,
        },
      }
      const orderedAnswers = activeAttempt.questions.map((question) => {
        const answer = mergedAnswers[question.questionIndex]
        return {
          questionIndex: question.questionIndex,
          answer: answer?.answer ?? '',
          responseMs: answer?.responseMs ?? 0,
        }
      })
      const startedAt = attemptStartedAtRef.current ?? Date.now()
      const durationSec = Math.round((Date.now() - startedAt) / 1000)
      finishMutation.mutate({
        attemptId: activeAttempt.attemptId,
        answers: orderedAnswers,
        durationSec: Math.max(1, durationSec),
      })
      return
    }

    const nextIndex = currentQuestionIndex + 1
    setCurrentQuestionIndex(nextIndex)
    const nextQuestionId = activeAttempt.questions[nextIndex].questionIndex
    setCurrentAnswer(answers[nextQuestionId]?.answer ?? '')
    shownAtRef.current = Date.now()
  }

  const startNewQuiz = () => {
    setResult(null)
    startMutation.mutate()
  }

  const openHistoryAttempt = async (attemptId: string) => {
    try {
      setLoadingAttemptId(attemptId)
      const details = await getQuizAttempt(attemptId, userId)
      setResult(details)
      setActiveAttempt(null)
    } finally {
      setLoadingAttemptId(null)
    }
  }

  const resetToSetup = () => {
    setActiveAttempt(null)
    setCurrentQuestionIndex(0)
    setCurrentAnswer('')
    setAnswers({})
    attemptStartedAtRef.current = null
  }

  if (activeAttempt && currentQuestion) {
    return (
      <Stack spacing={2}>
        <Typography variant="h5" className="font-bold tracking-tight">
          {tt('quizTitle')}
        </Typography>
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                <Typography variant="subtitle2" color="text.secondary">
                  {modeInfo.label}
                </Typography>
                <Chip label={`${currentQuestionIndex + 1} / ${questions.length}`} size="small" />
              </Stack>
              <LinearProgress variant="determinate" value={progress} />
              <Typography
                variant="h6"
                dir={promptDirection}
                sx={{ textAlign: promptDirection === 'rtl' ? 'right' : 'left' }}
              >
                {currentQuestion.prompt}
              </Typography>

              {modeInfo.needsOptions ? (
                <Stack spacing={1}>
                  {(currentQuestion.options ?? []).map((option) => (
                    <Button
                      key={option}
                      variant={currentAnswer === option ? 'contained' : 'outlined'}
                      onClick={() => setCurrentAnswer(option)}
                      dir={answerDirection}
                      sx={{ justifyContent: answerDirection === 'rtl' ? 'flex-end' : 'flex-start' }}
                    >
                      {option}
                    </Button>
                  ))}
                </Stack>
              ) : (
                <TextField
                  fullWidth
                  label={tt('quizYourAnswerLabel')}
                  value={currentAnswer}
                  onChange={(event) => setCurrentAnswer(event.target.value)}
                  autoFocus
                  inputProps={{ dir: answerDirection }}
                  sx={{
                    '& .MuiInputBase-input': {
                      textAlign: answerDirection === 'rtl' ? 'right' : 'left',
                    },
                  }}
                />
              )}

              <Stack direction="row" spacing={1} justifyContent="space-between">
                <Button variant="text" onClick={resetToSetup} disabled={finishMutation.isPending}>
                  {tt('quizCancel')}
                </Button>
                <Button
                  variant="contained"
                  onClick={goToNextQuestion}
                  disabled={!currentAnswer.trim() || finishMutation.isPending}
                >
                  {currentQuestionIndex === questions.length - 1
                    ? tt('quizFinish')
                    : tt('quizNext')}
                </Button>
              </Stack>
              {finishMutation.isPending && <LinearProgress />}
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    )
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" className="font-bold tracking-tight">
        {tt('quizTitle')}
      </Typography>

      {startMutation.isError && (
        <Alert severity="error">{(startMutation.error as Error).message}</Alert>
      )}
      {normalizedWarning && <Alert severity="warning">{normalizedWarning}</Alert>}
      {finishMutation.isError && (
        <Alert severity="error">{(finishMutation.error as Error).message}</Alert>
      )}

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="center">
              <Chip
                color={limitQuery.data?.remainingToday === 0 ? 'error' : 'primary'}
                label={`${tt('quizDailyUsage')}: ${limitQuery.data?.usedToday ?? 0} / ${limitQuery.data?.dailyLimit ?? 5}`}
              />
              <Chip
                variant="outlined"
                label={`${tt('quizSource')}: ${
                  activeAttempt?.source === 'deck'
                    ? tt('quizSourceDeck')
                    : activeAttempt?.source === 'pool-fallback'
                      ? tt('quizSourceDeckFallback')
                      : deckVocabularyIds?.length
                        ? tt('quizSourceDeckPreferred')
                        : tt('quizSourcePool')
                }`}
              />
              <Typography variant="caption" color="text.secondary">
                {tt('quizDailyLimitHint')}
              </Typography>
            </Stack>

            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
              <FormControl fullWidth>
                <InputLabel id="quiz-level-label">{tt('level')}</InputLabel>
                <Select
                  labelId="quiz-level-label"
                  label={tt('level')}
                  value={level}
                  onChange={(event) => setLevel(event.target.value as CEFRLevel)}
                >
                  {availableLevels.map((entry) => (
                    <MenuItem key={entry} value={entry}>
                      {entry}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <FormControl fullWidth>
                <InputLabel id="quiz-mode-label">{tt('quizMode')}</InputLabel>
                <Select
                  labelId="quiz-mode-label"
                  label={tt('quizMode')}
                  value={mode}
                  onChange={(event) => setMode(event.target.value as QuizMode)}
                >
                  {QUIZ_MODES.map((entry) => (
                    <MenuItem key={entry.value} value={entry.value}>
                      {getQuizModeInfo(entry.value, tt).label}
                    </MenuItem>
                  ))}
                </Select>
                <FormHelperText>{modeInfo.description}</FormHelperText>
              </FormControl>

              <FormControl fullWidth>
                <InputLabel id="quiz-preset-label">{tt('quizLength')}</InputLabel>
                <Select
                  labelId="quiz-preset-label"
                  label={tt('quizLength')}
                  value={preset}
                  onChange={(event) => setPreset(event.target.value as QuizPreset)}
                >
                  {QUIZ_PRESETS.map((entry) => (
                    <MenuItem key={entry.value} value={entry.value}>
                      {getQuizPresetLabel(entry.value, tt)}: {entry.questionCount}{' '}
                      {tt('quizQuestions')} ({getQuizPresetDuration(entry.value, tt)})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>

            <Typography variant="caption" color="text.secondary">
              {tt('quizSelected')}: {selectedPreset.label} ({selectedPreset.questionCount}{' '}
              {tt('quizQuestions')}, {selectedPreset.estimatedDuration})
            </Typography>

            <Button
              variant="contained"
              onClick={startNewQuiz}
              disabled={
                startMutation.isPending ||
                Boolean(limitQuery.data && limitQuery.data.remainingToday <= 0)
              }
            >
              {startMutation.isPending ? tt('quizPreparing') : tt('quizStart')}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardContent>
            <Stack spacing={1.5}>
              <Typography variant="h6">{tt('quizResult')}</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Chip label={`${tt('quizScore')}: ${result.score}%`} color="primary" />
                <Chip
                  label={`${tt('quizCorrect')}: ${result.correctCount}/${result.questionCount}`}
                  color="success"
                />
                <Chip label={`${tt('quizAccuracy')}: ${Math.round(result.accuracy * 100)}%`} />
              </Stack>
              <Stack spacing={1}>
                {result.answers.map((answer) => (
                  <Box key={answer.questionIndex} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1.25 }}>
                    <Typography
                      variant="subtitle2"
                      dir={resultPromptDirection}
                      sx={{ textAlign: resultPromptDirection === 'rtl' ? 'right' : 'left' }}
                    >
                      {tt('quizQuestionShort')}
                      {answer.questionIndex + 1}: {answer.prompt}
                    </Typography>
                    <Typography
                      variant="body2"
                      color={answer.isCorrect ? 'success.main' : 'error.main'}
                      dir={resultAnswerDirection}
                      sx={{ textAlign: resultAnswerDirection === 'rtl' ? 'right' : 'left' }}
                    >
                      {tt('quizYourAnswer')}: {answer.selectedAnswer || '—'}
                    </Typography>
                    {!answer.isCorrect && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        dir={resultAnswerDirection}
                        sx={{ textAlign: resultAnswerDirection === 'rtl' ? 'right' : 'left' }}
                      >
                        {tt('quizCorrectAnswer')}: {answer.correctAnswer}
                      </Typography>
                    )}
                  </Box>
                ))}
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="h6">{tt('quizHistory')}</Typography>
            {historyQuery.isLoading && <LinearProgress />}
            {historyQuery.data?.items.length ? (
              <Stack spacing={1}>
                {historyQuery.data.items.map((item) => (
                  <Box
                    key={item.id}
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 1,
                      p: 1.25,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: { xs: 'flex-start', sm: 'center' },
                      gap: 1,
                      flexDirection: { xs: 'column', sm: 'row' },
                    }}
                  >
                    <Stack spacing={0.25}>
                      <Typography variant="subtitle2">
                        {getQuizModeInfo(item.mode, tt).label} • {item.level}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(item.startedAt).toLocaleString()} • {item.correctCount}/{item.questionCount} • {item.score}%
                      </Typography>
                    </Stack>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={loadingAttemptId === item.id}
                      onClick={() => openHistoryAttempt(item.id)}
                    >
                      {loadingAttemptId === item.id ? tt('quizLoading') : tt('quizViewResult')}
                    </Button>
                  </Box>
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {tt('quizNoAttempts')}
              </Typography>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  )
}
