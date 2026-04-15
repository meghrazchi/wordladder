import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh'
import LocalOfferIcon from '@mui/icons-material/LocalOffer'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import {
  getWritingReview,
  listWritingReviewHistory,
  reviewWriting,
  type WritingReviewIssue,
  type WritingReviewRecord,
} from '../../api/writingReview'

type Props = {
  userId: string
  uiLang: string
  aiTokens?: number
  onReviewUsed?: () => void
  tt: (key: any) => string
}

type AnnotatedSegment = {
  key: string
  text: string
  issue?: WritingReviewIssue
}

function buildAnnotatedSegments(text: string, issues: WritingReviewIssue[]): AnnotatedSegment[] {
  if (!issues.length) return [{ key: 'plain-0', text }]

  const sorted = [...issues]
    .filter((issue) => Number.isInteger(issue.start) && Number.isInteger(issue.end))
    .filter((issue) => issue.start >= 0 && issue.end > issue.start && issue.end <= text.length)
    .sort((left, right) => left.start - right.start || left.end - right.end)

  const segments: AnnotatedSegment[] = []
  let cursor = 0
  let lastEnd = -1
  sorted.forEach((issue, index) => {
    if (issue.start < lastEnd) return
    if (cursor < issue.start) {
      segments.push({
        key: `plain-${index}-${cursor}`,
        text: text.slice(cursor, issue.start),
      })
    }
    segments.push({
      key: `issue-${issue.id}-${index}`,
      text: text.slice(issue.start, issue.end),
      issue,
    })
    cursor = issue.end
    lastEnd = issue.end
  })

  if (cursor < text.length) {
    segments.push({
      key: `plain-tail-${cursor}`,
      text: text.slice(cursor),
    })
  }

  return segments
}

function formatDate(value: string) {
  try {
    return new Date(value).toLocaleString()
  } catch {
    return value
  }
}

export default function WritingReviewPage({ userId, uiLang, aiTokens, onReviewUsed, tt }: Props) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null)

  const historyQuery = useQuery({
    queryKey: ['writing-review', 'history', userId],
    queryFn: () => listWritingReviewHistory(userId, 1, 20),
  })

  useEffect(() => {
    if (!selectedReviewId && historyQuery.data?.items?.length) {
      setSelectedReviewId(historyQuery.data.items[0].id)
    }
  }, [historyQuery.data?.items, selectedReviewId])

  const reviewQuery = useQuery({
    queryKey: ['writing-review', 'detail', selectedReviewId, userId],
    queryFn: () => getWritingReview(selectedReviewId!, userId),
    enabled: Boolean(selectedReviewId),
  })

  const reviewMutation = useMutation({
    mutationFn: (input: string) =>
      reviewWriting({
        userId,
        text: input,
        lang: uiLang,
      }),
    onSuccess: async (result) => {
      setSelectedReviewId(result.review.id)
      await queryClient.invalidateQueries({ queryKey: ['writing-review', 'history', userId] })
      await queryClient.invalidateQueries({
        queryKey: ['writing-review', 'detail', result.review.id, userId],
      })
      onReviewUsed?.()
    },
  })

  const selectedReview: WritingReviewRecord | undefined = reviewQuery.data?.review
  const selectedIssues = reviewQuery.data?.issues ?? []
  const annotatedSourceText = useMemo(
    () =>
      buildAnnotatedSegments(selectedReview?.sourceText ?? '', selectedIssues).filter(
        (segment) => segment.text.length > 0,
      ),
    [selectedIssues, selectedReview?.sourceText],
  )

  const canSubmit = text.trim().length >= 10 && !reviewMutation.isPending

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent className="space-y-3">
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1}
            alignItems={{ xs: 'flex-start', md: 'center' }}
            justifyContent="space-between"
          >
            <Typography variant="h5" className="font-bold tracking-tight">
              {tt('writingReviewTitle')}
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip
                icon={<LocalOfferIcon />}
                color="primary"
                variant="outlined"
                label={`${tt('writingReviewTokens')}: ${aiTokens ?? '—'}`}
              />
              <Chip
                icon={<AutoFixHighIcon />}
                variant="outlined"
                label={tt('writingReviewTokenCostHint')}
              />
            </Stack>
          </Stack>

          <Typography variant="body2" color="text.secondary">
            {tt('writingReviewSubtitle')}
          </Typography>

          <TextField
            label={tt('writingReviewInputLabel')}
            multiline
            minRows={7}
            maxRows={16}
            fullWidth
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={tt('writingReviewInputPlaceholder')}
            helperText={tt('writingReviewInputHint')}
          />

          <Stack direction="row" spacing={1} alignItems="center">
            <Button
              variant="contained"
              startIcon={
                reviewMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <AutoFixHighIcon />
              }
              onClick={() => reviewMutation.mutate(text.trim())}
              disabled={!canSubmit}
            >
              {reviewMutation.isPending ? tt('writingReviewReviewing') : tt('writingReviewSubmit')}
            </Button>
            {reviewMutation.isError ? (
              <Alert severity="error" sx={{ py: 0.25 }}>
                {(reviewMutation.error as Error).message}
              </Alert>
            ) : null}
          </Stack>
        </CardContent>
      </Card>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="stretch">
        <Card sx={{ flex: 1.3 }}>
          <CardContent className="space-y-3">
            <Typography variant="h6">{tt('writingReviewLatestResult')}</Typography>

            {reviewQuery.isLoading ? (
              <Stack direction="row" spacing={1} alignItems="center">
                <CircularProgress size={18} />
                <Typography variant="body2" color="text.secondary">
                  {tt('writingReviewLoading')}
                </Typography>
              </Stack>
            ) : !selectedReview ? (
              <Alert severity="info">{tt('writingReviewNoResults')}</Alert>
            ) : (
              <>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip
                    color="success"
                    label={`${tt('writingReviewScore')}: ${selectedReview.score}`}
                  />
                  <Chip
                    color="warning"
                    label={`${tt('writingReviewIssues')}: ${selectedReview.issueCount}`}
                  />
                  <Chip
                    color="secondary"
                    label={`${tt('writingReviewPointsEarned')}: +${selectedReview.pointsAwarded}`}
                  />
                  <Chip
                    variant="outlined"
                    label={`${tt('writingReviewDetectedLanguage')}: ${
                      selectedReview.detectedLanguageCode ?? '—'
                    }`}
                  />
                </Stack>

                {selectedReview.feedbackSummary ? (
                  <Alert severity="info">{selectedReview.feedbackSummary}</Alert>
                ) : null}

                <Divider />

                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    {tt('writingReviewOriginalWithHints')}
                  </Typography>
                  <Typography
                    variant="body1"
                    component="div"
                    sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}
                  >
                    {annotatedSourceText.map((segment) => {
                      if (!segment.issue) return <span key={segment.key}>{segment.text}</span>
                      const tooltipLabel = `${tt('writingReviewReplaceWith')}: ${
                        segment.issue.replacement
                      } — ${segment.issue.explanation}`
                      return (
                        <Tooltip key={segment.key} title={tooltipLabel} arrow>
                          <Box
                            component="span"
                            sx={{
                              textDecoration: 'line-through',
                              textDecorationColor: 'error.main',
                              textDecorationThickness: '2px',
                              backgroundColor: 'rgba(244, 67, 54, 0.08)',
                              borderRadius: 0.5,
                              px: 0.2,
                              cursor: 'help',
                            }}
                          >
                            {segment.text}
                          </Box>
                        </Tooltip>
                      )
                    })}
                  </Typography>
                </Box>

                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    {tt('writingReviewCorrectedText')}
                  </Typography>
                  <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
                    {selectedReview.correctedText}
                  </Typography>
                </Box>

                <Divider />

                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    {tt('writingReviewIssueList')}
                  </Typography>
                  {selectedIssues.length ? (
                    <Stack spacing={1}>
                      {selectedIssues.map((issue) => (
                        <Card key={issue.id} variant="outlined">
                          <CardContent sx={{ py: 1.25, '&:last-child': { pb: 1.25 } }}>
                            <Stack
                              direction={{ xs: 'column', sm: 'row' }}
                              spacing={1}
                              justifyContent="space-between"
                              alignItems={{ sm: 'center' }}
                            >
                              <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
                                <Chip
                                  size="small"
                                  variant="outlined"
                                  label={`${tt('writingReviewIssueCategory')}: ${issue.category}`}
                                />
                                <Chip
                                  size="small"
                                  color={issue.severity === 'high' ? 'error' : issue.severity === 'medium' ? 'warning' : 'default'}
                                  label={`${tt('writingReviewIssueSeverity')}: ${issue.severity}`}
                                />
                              </Stack>
                              <Typography variant="caption" color="text.secondary">
                                {issue.start}-{issue.end}
                              </Typography>
                            </Stack>
                            <Typography variant="body2" sx={{ mt: 1 }}>
                              <Box component="span" sx={{ textDecoration: 'line-through', color: 'error.main' }}>
                                {issue.original}
                              </Box>{' '}
                              {'→'}{' '}
                              <Box component="span" sx={{ color: 'success.main', fontWeight: 600 }}>
                                {issue.replacement}
                              </Box>
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                              {issue.explanation}
                            </Typography>
                          </CardContent>
                        </Card>
                      ))}
                    </Stack>
                  ) : (
                    <Alert icon={<ErrorOutlineIcon />} severity="success">
                      {tt('writingReviewNoIssues')}
                    </Alert>
                  )}
                </Box>
              </>
            )}
          </CardContent>
        </Card>

        <Card sx={{ flex: 0.85, minWidth: { md: 300 } }}>
          <CardContent className="space-y-2">
            <Typography variant="h6">{tt('writingReviewHistory')}</Typography>
            {historyQuery.isLoading ? (
              <Typography variant="body2" color="text.secondary">
                {tt('writingReviewLoading')}
              </Typography>
            ) : !historyQuery.data?.items?.length ? (
              <Alert severity="info">{tt('writingReviewNoResults')}</Alert>
            ) : (
              <List dense disablePadding>
                {historyQuery.data.items.map((item) => (
                  <ListItemButton
                    key={item.id}
                    selected={item.id === selectedReviewId}
                    onClick={() => setSelectedReviewId(item.id)}
                    sx={{ borderRadius: 1, mb: 0.5 }}
                  >
                    <ListItemText
                      primary={
                        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="body2" fontWeight={600}>
                            {tt('writingReviewScore')}: {item.score}
                          </Typography>
                          <Chip size="small" label={`+${item.pointsAwarded} ${tt('writingReviewPointsShort')}`} />
                        </Stack>
                      }
                      secondary={
                        <Stack spacing={0.25}>
                          <Typography variant="caption" color="text.secondary">
                            {formatDate(item.createdAt)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {item.sourcePreview}
                          </Typography>
                        </Stack>
                      }
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
          </CardContent>
        </Card>
      </Stack>
    </Stack>
  )
}
