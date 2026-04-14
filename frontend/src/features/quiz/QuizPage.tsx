import { useMemo, useRef, useState } from 'react'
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

const QUIZ_MODES: Array<{
  value: QuizMode
  label: string
  description: string
  needsOptions: boolean
}> = [
  {
    value: 'MCQ_WORD_TO_TRANSLATION',
    label: 'Pick translation (word -> translation)',
    description: 'You see a word and choose the correct translation.',
    needsOptions: true,
  },
  {
    value: 'MCQ_TRANSLATION_TO_WORD',
    label: 'Pick word (translation -> word)',
    description: 'You see a translation and choose the correct word.',
    needsOptions: true,
  },
  {
    value: 'TYPE_TRANSLATION',
    label: 'Type translation (word -> translation)',
    description: 'You see a word and type its translation.',
    needsOptions: false,
  },
  {
    value: 'TYPE_WORD',
    label: 'Type word (translation -> word)',
    description: 'You see a translation and type the word.',
    needsOptions: false,
  },
]

type QuizPreset = 'quick' | 'standard' | 'deep'

const QUIZ_PRESETS: Array<{
  value: QuizPreset
  label: string
  questionCount: number
  estimatedDuration: string
}> = [
  { value: 'quick', label: 'Quick quiz', questionCount: 10, estimatedDuration: '2-4 min' },
  { value: 'standard', label: 'Standard quiz', questionCount: 20, estimatedDuration: '5-8 min' },
  { value: 'deep', label: 'Deep test', questionCount: 30, estimatedDuration: '10-15 min (optional)' },
]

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

  const modeInfo = useMemo(
    () => QUIZ_MODES.find((entry) => entry.value === mode) ?? QUIZ_MODES[0],
    [mode],
  )
  const selectedPreset = useMemo(
    () => QUIZ_PRESETS.find((entry) => entry.value === preset) ?? QUIZ_PRESETS[0],
    [preset],
  )
  const questionCount = selectedPreset.questionCount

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
          Quiz Mode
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
              <Typography variant="h6">{currentQuestion.prompt}</Typography>

              {modeInfo.needsOptions ? (
                <Stack spacing={1}>
                  {(currentQuestion.options ?? []).map((option) => (
                    <Button
                      key={option}
                      variant={currentAnswer === option ? 'contained' : 'outlined'}
                      onClick={() => setCurrentAnswer(option)}
                    >
                      {option}
                    </Button>
                  ))}
                </Stack>
              ) : (
                <TextField
                  fullWidth
                  label="Your answer"
                  value={currentAnswer}
                  onChange={(event) => setCurrentAnswer(event.target.value)}
                  autoFocus
                />
              )}

              <Stack direction="row" spacing={1} justifyContent="space-between">
                <Button variant="text" onClick={resetToSetup} disabled={finishMutation.isPending}>
                  Cancel
                </Button>
                <Button
                  variant="contained"
                  onClick={goToNextQuestion}
                  disabled={!currentAnswer.trim() || finishMutation.isPending}
                >
                  {currentQuestionIndex === questions.length - 1 ? 'Finish quiz' : 'Next question'}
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
        Quiz Mode
      </Typography>

      {startMutation.isError && (
        <Alert severity="error">{(startMutation.error as Error).message}</Alert>
      )}
      {activeAttempt?.warning && <Alert severity="warning">{activeAttempt.warning}</Alert>}
      {finishMutation.isError && (
        <Alert severity="error">{(finishMutation.error as Error).message}</Alert>
      )}

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="center">
              <Chip
                color={limitQuery.data?.remainingToday === 0 ? 'error' : 'primary'}
                label={`Quizzes today: ${limitQuery.data?.usedToday ?? 0} / ${limitQuery.data?.dailyLimit ?? 5}`}
              />
              <Chip
                variant="outlined"
                label={`Source: ${
                  activeAttempt?.source === 'deck'
                    ? 'Deck words'
                    : activeAttempt?.source === 'pool-fallback'
                      ? 'Deck fallback to pool'
                      : deckVocabularyIds?.length
                        ? 'Deck words (preferred)'
                        : 'Vocabulary pool'
                }`}
              />
              <Typography variant="caption" color="text.secondary">
                Max 5 quizzes per day.
              </Typography>
            </Stack>

            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
              <FormControl fullWidth>
                <InputLabel id="quiz-level-label">Level</InputLabel>
                <Select
                  labelId="quiz-level-label"
                  label="Level"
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
                <InputLabel id="quiz-mode-label">Quiz mode</InputLabel>
                <Select
                  labelId="quiz-mode-label"
                  label="Quiz mode"
                  value={mode}
                  onChange={(event) => setMode(event.target.value as QuizMode)}
                >
                  {QUIZ_MODES.map((entry) => (
                    <MenuItem key={entry.value} value={entry.value}>
                      {entry.label}
                    </MenuItem>
                  ))}
                </Select>
                <FormHelperText>{modeInfo.description}</FormHelperText>
              </FormControl>

              <FormControl fullWidth>
                <InputLabel id="quiz-preset-label">Quiz length</InputLabel>
                <Select
                  labelId="quiz-preset-label"
                  label="Quiz length"
                  value={preset}
                  onChange={(event) => setPreset(event.target.value as QuizPreset)}
                >
                  {QUIZ_PRESETS.map((entry) => (
                    <MenuItem key={entry.value} value={entry.value}>
                      {entry.label}: {entry.questionCount} questions ({entry.estimatedDuration})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>

            <Typography variant="caption" color="text.secondary">
              Selected: {selectedPreset.label} ({selectedPreset.questionCount} questions, {selectedPreset.estimatedDuration})
            </Typography>

            <Button
              variant="contained"
              onClick={startNewQuiz}
              disabled={
                startMutation.isPending ||
                Boolean(limitQuery.data && limitQuery.data.remainingToday <= 0)
              }
            >
              {startMutation.isPending ? 'Preparing quiz...' : 'Start quiz'}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardContent>
            <Stack spacing={1.5}>
              <Typography variant="h6">Quiz result</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Chip label={`Score: ${result.score}%`} color="primary" />
                <Chip label={`Correct: ${result.correctCount}/${result.questionCount}`} color="success" />
                <Chip label={`Accuracy: ${Math.round(result.accuracy * 100)}%`} />
              </Stack>
              <Stack spacing={1}>
                {result.answers.map((answer) => (
                  <Box key={answer.questionIndex} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1.25 }}>
                    <Typography variant="subtitle2">Q{answer.questionIndex + 1}: {answer.prompt}</Typography>
                    <Typography variant="body2" color={answer.isCorrect ? 'success.main' : 'error.main'}>
                      Your answer: {answer.selectedAnswer || '—'}
                    </Typography>
                    {!answer.isCorrect && (
                      <Typography variant="caption" color="text.secondary">
                        Correct answer: {answer.correctAnswer}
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
            <Typography variant="h6">Quiz history</Typography>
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
                        {item.mode} • {item.level}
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
                      {loadingAttemptId === item.id ? 'Loading...' : 'View result'}
                    </Button>
                  </Box>
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                No quiz attempts yet.
              </Typography>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  )
}
