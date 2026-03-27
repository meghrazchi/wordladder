import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  MenuItem,
  Pagination,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const POS_OPTIONS = [
  'NOUN',
  'VERB',
  'ADJ',
  'ADV',
  'PRON',
  'DET',
  'ADP',
  'CONJ',
  'INTJ',
  'NUM',
  'AUX',
  'PART',
  'PROPN',
  'OTHER',
] as const;
const MODERATION_STATUSES = ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED'] as const;

type ModerationStatus = (typeof MODERATION_STATUSES)[number];

type SummaryResponse = {
  counts: Record<ModerationStatus, number>;
  recentPending: Array<{
    id: string;
    word: string;
    languageCode: string;
    level: string;
    updatedAt: string;
  }>;
};

type VocabularyListResponse = {
  total: number;
  items: Array<{
    id: string;
    word: string;
    lemma?: string | null;
    languageCode: string;
    level: string;
    rank: number;
    example?: string | null;
    notes?: string | null;
    moderationStatus: ModerationStatus;
    moderationNotes?: string | null;
    moderatedAt?: string | null;
    updatedAt: string;
    _count?: { translations: number };
  }>;
};

type VocabularyDetail = {
  id: string;
  languageCode: string;
  word: string;
  lemma: string;
  rank: number;
  level: string;
  pos: string;
  pronunciation?: string | null;
  grammar?: string | null;
  example?: string | null;
  notes?: string | null;
  moderationStatus: ModerationStatus;
  moderationNotes?: string | null;
  moderatedAt?: string | null;
  translations: Array<{
    id: string;
    languageCode: string;
    definition: string;
    example?: string | null;
    notes?: string | null;
    updatedAt: string;
  }>;
};

type ReviewForm = {
  languageCode: string;
  word: string;
  lemma: string;
  rank: string;
  level: string;
  pos: string;
  pronunciation: string;
  grammar: string;
  example: string;
  notes: string;
  moderationNotes: string;
};

export default function ModerationPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ModerationStatus>('PENDING');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<ReviewForm | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['admin', 'moderation', 'summary'],
    queryFn: () => api<SummaryResponse>('/admin/vocabulary/moderation-summary'),
  });

  const queueQuery = useQuery({
    queryKey: ['admin', 'moderation', page, statusFilter, search],
    queryFn: () =>
      api<VocabularyListResponse>(
        `/admin/vocabulary?limit=12&page=${page}&moderationStatus=${encodeURIComponent(statusFilter)}` +
          (search ? `&q=${encodeURIComponent(search)}` : ''),
      ),
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'moderation', 'detail', selectedId],
    queryFn: () => api<VocabularyDetail>(`/admin/vocabulary/${selectedId}`),
    enabled: !!selectedId,
  });

  useEffect(() => {
    if (!detailQuery.data) return;
    setForm({
      languageCode: detailQuery.data.languageCode,
      word: detailQuery.data.word,
      lemma: detailQuery.data.lemma,
      rank: String(detailQuery.data.rank),
      level: detailQuery.data.level,
      pos: detailQuery.data.pos,
      pronunciation: detailQuery.data.pronunciation ?? '',
      grammar: detailQuery.data.grammar ?? '',
      example: detailQuery.data.example ?? '',
      notes: detailQuery.data.notes ?? '',
      moderationNotes: detailQuery.data.moderationNotes ?? '',
    });
    setActionError(null);
  }, [detailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api('/admin/vocabulary', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  });

  const moderateMutation = useMutation({
    mutationFn: ({
      id,
      moderationStatus,
      moderationNotes,
    }: {
      id: string;
      moderationStatus: ModerationStatus;
      moderationNotes?: string;
    }) =>
      api(`/admin/vocabulary/${id}/moderation`, {
        method: 'PATCH',
        body: JSON.stringify({ moderationStatus, moderationNotes }),
      }),
  });

  if (summaryQuery.isLoading || queueQuery.isLoading) return <LoadingState />;
  if (summaryQuery.isError) return <ErrorState message={(summaryQuery.error as Error).message} />;
  if (queueQuery.isError) return <ErrorState message={(queueQuery.error as Error).message} />;

  const buildPayload = () => {
    if (!selectedId || !form) return null;
    return {
      id: selectedId,
      languageCode: form.languageCode.trim(),
      word: form.word.trim(),
      lemma: form.lemma.trim() || form.word.trim(),
      rank: Number(form.rank),
      level: form.level,
      pos: form.pos,
      pronunciation: form.pronunciation.trim() || null,
      grammar: form.grammar.trim() || null,
      example: form.example.trim() || null,
      notes: form.notes.trim() || null,
    };
  };

  const refreshLists = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'moderation'] }),
      qc.invalidateQueries({ queryKey: ['admin', 'vocab'] }),
    ]);
  };

  const handleSave = async () => {
    const payload = buildPayload();
    if (!payload) return;
    try {
      setActionError(null);
      await saveMutation.mutateAsync(payload);
      await refreshLists();
    } catch (error) {
      setActionError((error as Error).message);
    }
  };

  const handleReviewAction = async (nextStatus: ModerationStatus) => {
    const payload = buildPayload();
    if (!payload || !selectedId) return;
    try {
      setActionError(null);
      await saveMutation.mutateAsync(payload);
      await moderateMutation.mutateAsync({
        id: selectedId,
        moderationStatus: nextStatus,
        moderationNotes: form?.moderationNotes.trim() || undefined,
      });
      await refreshLists();
      setSelectedId(null);
      setForm(null);
    } catch (error) {
      setActionError((error as Error).message);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        {MODERATION_STATUSES.map((status) => (
          <SummaryCard
            key={status}
            label={status}
            value={summaryQuery.data?.counts[status] ?? 0}
            active={statusFilter === status}
            onClick={() => {
              setPage(1);
              setStatusFilter(status);
            }}
          />
        ))}
      </Stack>

      <Card>
        <CardContent>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            justifyContent="space-between"
            alignItems={{ xs: 'stretch', md: 'center' }}
            mb={2}
          >
            <Box>
              <Typography variant="h6">Content Moderation</Typography>
              <Typography variant="body2" color="text.secondary">
                Review pending vocabulary before it reaches the study app.
              </Typography>
            </Box>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField
                size="small"
                label="Search queue"
                placeholder="word, lemma, notes"
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
              />
              <FormControl size="small" sx={{ minWidth: 160 }}>
                <Select
                  value={statusFilter}
                  onChange={(event) => {
                    setPage(1);
                    setStatusFilter(event.target.value as ModerationStatus);
                  }}
                >
                  {MODERATION_STATUSES.map((status) => (
                    <MenuItem key={status} value={status}>
                      {status}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Button variant="outlined" onClick={() => refreshLists()}>
                Refresh
              </Button>
            </Stack>
          </Stack>

          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Word</TableCell>
                  <TableCell>Language</TableCell>
                  <TableCell>Level</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Translations</TableCell>
                  <TableCell>Example</TableCell>
                  <TableCell>Updated</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {queueQuery.data?.items.length ? (
                  queueQuery.data.items.map((item) => (
                    <TableRow key={item.id} hover>
                      <TableCell>
                        <Stack spacing={0.25}>
                          <Typography variant="body2">{item.word}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {item.lemma ?? 'No lemma'}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>{item.languageCode}</TableCell>
                      <TableCell>{item.level}</TableCell>
                      <TableCell>
                        <StatusChip status={item.moderationStatus} />
                      </TableCell>
                      <TableCell>{item._count?.translations ?? 0}</TableCell>
                      <TableCell sx={{ maxWidth: 260 }}>
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {item.example ?? item.notes ?? 'No example or notes'}
                        </Typography>
                      </TableCell>
                      <TableCell>{formatDate(item.updatedAt)}</TableCell>
                      <TableCell align="right">
                        <Button size="small" variant="contained" onClick={() => setSelectedId(item.id)}>
                          Review
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 3 }}>
                        No items matched this moderation view.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>

          <Stack direction="row" justifyContent="space-between" alignItems="center" mt={2}>
            <Typography variant="body2" color="text.secondary">
              Queue size: {queueQuery.data?.total ?? 0}
            </Typography>
            <Pagination
              page={page}
              onChange={(_, value) => setPage(value)}
              count={Math.max(1, Math.ceil((queueQuery.data?.total ?? 0) / 12))}
              size="small"
            />
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Recently queued
          </Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
            {summaryQuery.data?.recentPending.length ? (
              summaryQuery.data.recentPending.map((entry) => (
                <Paper key={entry.id} variant="outlined" sx={{ p: 1.5, flex: 1 }}>
                  <Typography variant="subtitle2">{entry.word}</Typography>
                  <Typography variant="caption" color="text.secondary" display="block">
                    {entry.languageCode} • {entry.level}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Updated {formatDate(entry.updatedAt)}
                  </Typography>
                </Paper>
              ))
            ) : (
              <Typography variant="body2" color="text.secondary">
                No pending items right now.
              </Typography>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Dialog
        open={!!selectedId}
        onClose={() => {
          setSelectedId(null);
          setForm(null);
          setActionError(null);
        }}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Review vocabulary entry</DialogTitle>
        <DialogContent dividers>
          {detailQuery.isLoading || !form ? (
            <LoadingState />
          ) : detailQuery.isError ? (
            <ErrorState message={(detailQuery.error as Error).message} />
          ) : (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ md: 'center' }}>
                <StatusChip status={detailQuery.data?.moderationStatus ?? 'PENDING'} />
                <Typography variant="body2" color="text.secondary">
                  Last moderated:{' '}
                  {detailQuery.data?.moderatedAt ? formatDate(detailQuery.data.moderatedAt) : 'Not yet'}
                </Typography>
              </Stack>

              {actionError && <Alert severity="error">{actionError}</Alert>}

              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  label="Language code"
                  value={form.languageCode}
                  onChange={(event) => setForm((current) => current && { ...current, languageCode: event.target.value })}
                  size="small"
                  fullWidth
                />
                <TextField
                  label="Rank"
                  type="number"
                  value={form.rank}
                  onChange={(event) => setForm((current) => current && { ...current, rank: event.target.value })}
                  size="small"
                  fullWidth
                />
                <TextField
                  select
                  label="Level"
                  value={form.level}
                  onChange={(event) => setForm((current) => current && { ...current, level: event.target.value })}
                  size="small"
                  fullWidth
                >
                  {LEVELS.map((level) => (
                    <MenuItem key={level} value={level}>
                      {level}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>

              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  label="Word"
                  value={form.word}
                  onChange={(event) => setForm((current) => current && { ...current, word: event.target.value })}
                  size="small"
                  fullWidth
                />
                <TextField
                  label="Lemma"
                  value={form.lemma}
                  onChange={(event) => setForm((current) => current && { ...current, lemma: event.target.value })}
                  size="small"
                  fullWidth
                />
              </Stack>

              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  select
                  label="Part of speech"
                  value={form.pos}
                  onChange={(event) => setForm((current) => current && { ...current, pos: event.target.value })}
                  size="small"
                  fullWidth
                >
                  {POS_OPTIONS.map((pos) => (
                    <MenuItem key={pos} value={pos}>
                      {pos}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Pronunciation"
                  value={form.pronunciation}
                  onChange={(event) =>
                    setForm((current) => current && { ...current, pronunciation: event.target.value })
                  }
                  size="small"
                  fullWidth
                />
                <TextField
                  label="Grammar"
                  value={form.grammar}
                  onChange={(event) => setForm((current) => current && { ...current, grammar: event.target.value })}
                  size="small"
                  fullWidth
                />
              </Stack>

              <TextField
                label="Example"
                value={form.example}
                onChange={(event) => setForm((current) => current && { ...current, example: event.target.value })}
                size="small"
                multiline
                minRows={3}
                fullWidth
              />
              <TextField
                label="Notes"
                value={form.notes}
                onChange={(event) => setForm((current) => current && { ...current, notes: event.target.value })}
                size="small"
                multiline
                minRows={3}
                fullWidth
              />
              <TextField
                label="Moderation notes"
                value={form.moderationNotes}
                onChange={(event) =>
                  setForm((current) => current && { ...current, moderationNotes: event.target.value })
                }
                size="small"
                multiline
                minRows={2}
                fullWidth
                helperText="Visible to admins only. Use this for rejection reasons or review context."
              />

              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Translations
                </Typography>
                <Stack spacing={1}>
                  {detailQuery.data?.translations.length ? (
                    detailQuery.data.translations.map((translation) => (
                      <Paper key={translation.id} variant="outlined" sx={{ p: 1.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {translation.languageCode}
                        </Typography>
                        <Typography variant="body2">{translation.definition}</Typography>
                        {translation.example && (
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                            Example: {translation.example}
                          </Typography>
                        )}
                        {translation.notes && (
                          <Typography variant="caption" color="text.secondary" display="block">
                            Notes: {translation.notes}
                          </Typography>
                        )}
                      </Paper>
                    ))
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      No translations stored for this entry.
                    </Typography>
                  )}
                </Stack>
              </Box>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Button
            onClick={() => {
              setSelectedId(null);
              setForm(null);
              setActionError(null);
            }}
          >
            Close
          </Button>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button
              variant="outlined"
              onClick={() => handleSave()}
              disabled={!form || saveMutation.isPending || moderateMutation.isPending}
            >
              Save edits
            </Button>
            <Button
              variant="outlined"
              onClick={() => handleReviewAction('PENDING')}
              disabled={!form || saveMutation.isPending || moderateMutation.isPending}
            >
              Return to pending
            </Button>
            <Button
              color="error"
              variant="contained"
              onClick={() => handleReviewAction('REJECTED')}
              disabled={!form || saveMutation.isPending || moderateMutation.isPending}
            >
              Reject
            </Button>
            <Button
              color="success"
              variant="contained"
              onClick={() => handleReviewAction('APPROVED')}
              disabled={!form || saveMutation.isPending || moderateMutation.isPending}
            >
              Approve
            </Button>
          </Stack>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function SummaryCard({
  label,
  value,
  active,
  onClick,
}: {
  label: string;
  value: number;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <Card
      variant="outlined"
      sx={{
        flex: 1,
        minWidth: 0,
        borderColor: active ? 'primary.main' : undefined,
      }}
    >
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Box>
            <Typography variant="body2" color="text.secondary">
              {label}
            </Typography>
            <Typography variant="h5">{value.toLocaleString()}</Typography>
          </Box>
          <Button size="small" onClick={onClick}>
            View
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}

function StatusChip({ status }: { status: ModerationStatus }) {
  const color =
    status === 'APPROVED'
      ? 'success'
      : status === 'PENDING'
        ? 'warning'
        : status === 'REJECTED'
          ? 'error'
          : 'default';
  return <Chip size="small" label={status} color={color} />;
}

function formatDate(value?: string | null) {
  if (!value) return 'N/A';
  return new Date(value).toLocaleString('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
