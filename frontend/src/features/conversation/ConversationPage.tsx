import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  InputLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import SmartToyIcon from '@mui/icons-material/SmartToy'
import SendIcon from '@mui/icons-material/Send'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import LockIcon from '@mui/icons-material/Lock'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  closeConversationSession,
  getConversationSession,
  listConversationSessions,
  sendConversationMessage,
  startConversationSession,
  type ConversationMessage,
} from '../../api/aiConversation'
import type { CEFRLevel } from '../../api/vocabulary'

type Props = {
  userId: string
  level: CEFRLevel
  learningLang: string
  learningLangLabel?: string
  deckWords?: string[]
  uiLang: string
  aiTokens?: number
  onConversationUsed?: () => void
  tt: (key: any) => string
}

type ScenarioOption = {
  value: 'daily' | 'travel' | 'work' | 'exam' | 'custom'
  labelKey: string
  prompt: string
}

type PendingUserMessage = {
  id: string
  sessionId: string
  content: string
}

const scenarioOptions: ScenarioOption[] = [
  {
    value: 'daily',
    labelKey: 'conversationScenarioDaily',
    prompt: 'Daily life chat about routine, hobbies, and plans',
  },
  {
    value: 'travel',
    labelKey: 'conversationScenarioTravel',
    prompt: 'Travel scenario at airport, hotel, and asking directions',
  },
  {
    value: 'work',
    labelKey: 'conversationScenarioWork',
    prompt: 'Work meeting and project update conversation',
  },
  {
    value: 'exam',
    labelKey: 'conversationScenarioExam',
    prompt: 'Oral exam style conversation with confidence coaching',
  },
  {
    value: 'custom',
    labelKey: 'conversationScenarioCustom',
    prompt: '',
  },
]

const MAX_DECK_WORDS_PER_REQUEST = 40

export default function ConversationPage({
  userId,
  level,
  learningLang,
  learningLangLabel,
  deckWords = [],
  uiLang,
  aiTokens,
  onConversationUsed,
  tt,
}: Props) {
  const queryClient = useQueryClient()
  const [selectedScenario, setSelectedScenario] = useState<ScenarioOption['value']>('daily')
  const [customScenario, setCustomScenario] = useState('')
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [messageInput, setMessageInput] = useState('')
  const [pendingUserMessage, setPendingUserMessage] = useState<PendingUserMessage | null>(null)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  const sessionsQuery = useQuery({
    queryKey: ['conversation', 'sessions', userId],
    queryFn: () => listConversationSessions(userId, 1, 20),
  })

  useEffect(() => {
    if (!selectedSessionId && sessionsQuery.data?.items?.length) {
      setSelectedSessionId(sessionsQuery.data.items[0].id)
    }
  }, [selectedSessionId, sessionsQuery.data?.items])

  const sessionQuery = useQuery({
    queryKey: ['conversation', 'session', selectedSessionId, userId],
    queryFn: () => getConversationSession(selectedSessionId!, userId),
    enabled: Boolean(selectedSessionId),
  })

  const startMutation = useMutation({
    mutationFn: (scenario: string) =>
      startConversationSession({
        userId,
        level,
        lang: uiLang,
        learningLang,
        scenario,
        deckWords: normalizedDeckWords,
      }),
    onSuccess: async (result) => {
      setSelectedSessionId(result.session.id)
      await queryClient.invalidateQueries({ queryKey: ['conversation', 'sessions', userId] })
      await queryClient.invalidateQueries({ queryKey: ['conversation', 'session', result.session.id, userId] })
      onConversationUsed?.()
    },
  })

  const sendMutation = useMutation({
    mutationFn: (payload: { sessionId: string; message: string }) =>
      sendConversationMessage(payload.sessionId, {
        userId,
        message: payload.message,
        deckWords: normalizedDeckWords,
      }),
    onSuccess: async (result, variables) => {
      setPendingUserMessage(null)
      queryClient.setQueryData(
        ['conversation', 'session', variables.sessionId, userId],
        (current: { session: typeof result.session; messages: ConversationMessage[] } | undefined) => {
          if (!current) {
            return {
              session: result.session,
              messages: result.messages,
            }
          }
          const existingMessages = Array.isArray(current.messages) ? current.messages : []
          const seenIds = new Set(existingMessages.map((message) => message.id))
          const mergedMessages = [
            ...existingMessages,
            ...result.messages.filter((message) => !seenIds.has(message.id)),
          ]
          return {
            ...current,
            session: result.session,
            messages: mergedMessages,
          }
        },
      )
      await queryClient.invalidateQueries({
        queryKey: ['conversation', 'session', variables.sessionId, userId],
      })
      await queryClient.invalidateQueries({ queryKey: ['conversation', 'sessions', userId] })
      onConversationUsed?.()
    },
    onError: (_error, variables) => {
      if (selectedSessionId === variables.sessionId) {
        setMessageInput(variables.message)
      }
      setPendingUserMessage(null)
    },
  })

  const closeMutation = useMutation({
    mutationFn: (sessionId: string) => closeConversationSession(sessionId, userId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['conversation', 'sessions', userId] })
      if (selectedSessionId) {
        await queryClient.invalidateQueries({
          queryKey: ['conversation', 'session', selectedSessionId, userId],
        })
      }
    },
  })

  const effectiveScenario = useMemo(() => {
    const preset = scenarioOptions.find((entry) => entry.value === selectedScenario)
    if (!preset) return ''
    if (preset.value === 'custom') return customScenario.trim()
    return preset.prompt
  }, [customScenario, selectedScenario])

  const normalizedDeckWords = useMemo(() => {
    if (!Array.isArray(deckWords) || deckWords.length === 0) return [] as string[]

    const seen = new Set<string>()
    const cleaned: string[] = []
    for (const value of deckWords) {
      const word = value?.trim()
      if (!word) continue
      if (word.length > 80) continue
      const key = word.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      cleaned.push(word)
      if (cleaned.length >= MAX_DECK_WORDS_PER_REQUEST) break
    }
    return cleaned
  }, [deckWords])
  const deckWordsPreview = useMemo(() => normalizedDeckWords.slice(0, 6), [normalizedDeckWords])
  const displayLearningLanguage =
    learningLangLabel?.trim() || learningLang.trim().toUpperCase()

  const isSessionClosed = sessionQuery.data?.session.status === 'CLOSED'
  const messages = sessionQuery.data?.messages ?? []
  const pendingForSelectedSession =
    pendingUserMessage && selectedSessionId === pendingUserMessage.sessionId
      ? pendingUserMessage
      : null
  const displayMessages = useMemo(() => {
    if (!pendingForSelectedSession) return messages
    return [
      ...messages,
      {
        id: pendingForSelectedSession.id,
        role: 'USER',
        content: pendingForSelectedSession.content,
        tokenCost: 0,
        createdAt: new Date().toISOString(),
      } satisfies ConversationMessage,
    ]
  }, [messages, pendingForSelectedSession])
  const waitingForAssistant = sendMutation.isPending && Boolean(pendingForSelectedSession)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [displayMessages.length, waitingForAssistant])

  const canStart =
    !startMutation.isPending &&
    (selectedScenario !== 'custom' || (selectedScenario === 'custom' && customScenario.trim().length >= 3))

  const canSend =
    !sendMutation.isPending &&
    Boolean(selectedSessionId) &&
    !isSessionClosed &&
    messageInput.trim().length > 0

  const handleSendMessage = () => {
    if (!selectedSessionId || !canSend) return
    const outgoingMessage = messageInput.trim()
    if (!outgoingMessage) return

    setMessageInput('')
    setPendingUserMessage({
      id: `pending-${Date.now()}`,
      sessionId: selectedSessionId,
      content: outgoingMessage,
    })
    sendMutation.mutate({
      sessionId: selectedSessionId,
      message: outgoingMessage,
    })
  }

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
            <Stack spacing={0.5}>
              <Typography variant="h5" className="font-bold tracking-tight">
                {tt('conversationTitle')}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {tt('conversationSubtitle')}
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Chip icon={<SmartToyIcon />} color="secondary" label={`${tt('conversationTokens')}: ${aiTokens ?? '—'}`} />
              <Chip variant="outlined" label={tt('conversationTokenCostHint')} />
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Alert severity="info" variant="outlined">
              <Stack spacing={1}>
                <Typography variant="body2">{tt('conversationHintDeckBased')}</Typography>
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                  <Chip
                    size="small"
                    label={`${tt('conversationHintDeckLanguageLabel')}: ${displayLearningLanguage}`}
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`${tt('conversationHintDeckWordsLabel')}: ${normalizedDeckWords.length}`}
                  />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {deckWordsPreview.length
                    ? `${tt('conversationHintDeckWordsPreview')}: ${deckWordsPreview.join(', ')}`
                    : tt('conversationHintNoDeckWords')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {tt('conversationHintTopicLock')}
                </Typography>
              </Stack>
            </Alert>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
              <FormControl size="small" sx={{ minWidth: { xs: '100%', md: 260 } }}>
                <InputLabel id="conversation-scenario-label">{tt('conversationScenario')}</InputLabel>
                <Select
                  labelId="conversation-scenario-label"
                  value={selectedScenario}
                  label={tt('conversationScenario')}
                  onChange={(event) => setSelectedScenario(event.target.value as ScenarioOption['value'])}
                >
                  {scenarioOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {tt(option.labelKey)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {selectedScenario === 'custom' ? (
                <TextField
                  size="small"
                  fullWidth
                  label={tt('conversationScenarioCustom')}
                  placeholder={tt('conversationScenarioPlaceholder')}
                  value={customScenario}
                  onChange={(event) => setCustomScenario(event.target.value)}
                />
              ) : null}
              <Button
                variant="contained"
                startIcon={<PlayArrowIcon />}
                onClick={() => startMutation.mutate(effectiveScenario)}
                disabled={!canStart}
              >
                {startMutation.isPending ? tt('conversationStarting') : tt('conversationStart')}
              </Button>
            </Stack>
            {startMutation.isError ? (
              <Typography variant="body2" color="error">
                {(startMutation.error as Error).message}
              </Typography>
            ) : null}
          </Stack>
        </CardContent>
      </Card>

      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems="stretch">
        <Card sx={{ width: { xs: '100%', lg: 320 }, flexShrink: 0 }}>
          <CardContent>
            <Stack spacing={1}>
              <Typography variant="h6">{tt('conversationHistory')}</Typography>
              <Divider />
              {sessionsQuery.isLoading ? (
                <Typography variant="body2" color="text.secondary">
                  {tt('conversationLoading')}
                </Typography>
              ) : sessionsQuery.isError ? (
                <Typography variant="body2" color="error">
                  {(sessionsQuery.error as Error).message}
                </Typography>
              ) : sessionsQuery.data?.items.length ? (
                <List dense sx={{ maxHeight: 420, overflowY: 'auto' }}>
                  {sessionsQuery.data.items.map((session) => (
                    <ListItemButton
                      key={session.id}
                      selected={selectedSessionId === session.id}
                      onClick={() => setSelectedSessionId(session.id)}
                    >
                      <ListItemText
                        primary={`${session.level} · ${session.scenario}`}
                        secondary={session.latestMessage || tt('conversationOpenSession')}
                        secondaryTypographyProps={{
                          sx: {
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          },
                        }}
                      />
                    </ListItemButton>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {tt('conversationNoSessions')}
                </Typography>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Card sx={{ flex: 1 }}>
          <CardContent>
            <Stack spacing={1.5}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="h6">{tt('conversationNewSession')}</Typography>
                {sessionQuery.data?.session ? (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`${sessionQuery.data.session.level} · ${sessionQuery.data.session.learningLanguageCode.toUpperCase()}`}
                    />
                    {isSessionClosed ? (
                      <Chip size="small" icon={<LockIcon />} label={tt('conversationSessionClosed')} />
                    ) : (
                      <Button
                        size="small"
                        color="warning"
                        onClick={() => selectedSessionId && closeMutation.mutate(selectedSessionId)}
                        disabled={closeMutation.isPending || !selectedSessionId}
                      >
                        {tt('conversationCloseSession')}
                      </Button>
                    )}
                  </Stack>
                ) : null}
              </Stack>

              <Box
                sx={{
                  border: (theme) => `1px solid ${theme.palette.divider}`,
                  borderRadius: 2,
                  p: 1.5,
                  minHeight: 340,
                  maxHeight: 460,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1,
                  bgcolor: 'background.default',
                }}
              >
                {sessionQuery.isLoading ? (
                  <Typography variant="body2" color="text.secondary">
                    {tt('conversationLoading')}
                  </Typography>
                ) : displayMessages.length ? (
                  displayMessages.map((message: ConversationMessage) => {
                    const isAssistant = message.role === 'ASSISTANT'
                    return (
                      <Box
                        key={message.id}
                        sx={{
                          alignSelf: isAssistant ? 'flex-start' : 'flex-end',
                          maxWidth: '82%',
                          px: 1.5,
                          py: 1,
                          borderRadius: 2,
                          bgcolor: isAssistant ? 'rgba(17,197,198,0.12)' : 'rgba(255,122,69,0.16)',
                          border: '1px solid',
                          borderColor: isAssistant ? 'secondary.main' : 'primary.main',
                        }}
                      >
                        <Typography variant="caption" color="text.secondary">
                          {isAssistant ? 'AI' : 'You'}
                        </Typography>
                        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                          {message.content}
                        </Typography>
                      </Box>
                    )
                  })
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {tt('conversationNoMessages')}
                  </Typography>
                )}
                {waitingForAssistant ? (
                  <Box
                    sx={{
                      alignSelf: 'flex-start',
                      maxWidth: '82%',
                      px: 1.5,
                      py: 1,
                      borderRadius: 2,
                      bgcolor: 'rgba(17,197,198,0.12)',
                      border: '1px solid',
                      borderColor: 'secondary.main',
                    }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      AI
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                      <CircularProgress size={14} thickness={6} />
                      <Typography variant="body2" color="text.secondary">
                        {tt('conversationThinking')}
                      </Typography>
                    </Stack>
                  </Box>
                ) : null}
                <div ref={messagesEndRef} />
              </Box>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder={tt('conversationMessagePlaceholder')}
                  value={messageInput}
                  onChange={(event) => setMessageInput(event.target.value)}
                  disabled={!selectedSessionId || isSessionClosed}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && canSend) {
                      event.preventDefault()
                      handleSendMessage()
                    }
                  }}
                />
                <Button
                  variant="contained"
                  endIcon={<SendIcon />}
                  disabled={!canSend}
                  onClick={handleSendMessage}
                >
                  {sendMutation.isPending ? tt('conversationSending') : tt('conversationSend')}
                </Button>
              </Stack>

              {sendMutation.isError ? (
                <Typography variant="body2" color="error">
                  {(sendMutation.error as Error).message}
                </Typography>
              ) : null}
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </Stack>
  )
}
