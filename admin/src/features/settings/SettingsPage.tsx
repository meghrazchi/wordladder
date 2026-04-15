import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../lib/fetcher';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

type LanguageRow = {
  code: string;
  label: string;
  active: boolean;
};

type FeaturedSet = {
  id: string;
  name: string;
  slug: string;
  languageCode: string;
  levelHint?: string | null;
  description?: string | null;
  itemCount: number;
};

type StudyConfigResponse = {
  enabledLevels: string[];
  guestLevel: string;
  guestDailyNewWords: number;
  defaultDailyNewWords: number;
  maxDailyNewWords: number;
  defaultDailyReviewLimit: number;
  maxDailyReviewLimit: number;
  retryDelayMinutes: number;
  passCadenceDays: number[];
  featuredSetIds: string[];
  featuredSets: FeaturedSet[];
};

type SetOption = {
  id: string;
  name: string;
  slug: string;
  languageCode: string;
  levelHint?: string | null;
  _count: {
    items: number;
  };
};

type StudyForm = {
  enabledLevels: string[];
  guestDailyNewWords: number;
  defaultDailyNewWords: number;
  maxDailyNewWords: number;
  defaultDailyReviewLimit: number;
  maxDailyReviewLimit: number;
  retryDelayMinutes: number;
  passCadenceInput: string;
  featuredSetIds: string[];
};

type EmbeddingBackfillResponse = {
  requested: number;
  scanned: number;
  updated: number;
  skipped: number;
  filters?: {
    languageCode: string | null;
    level: string | null;
    setId: string | null;
  };
};

type EmbeddingSummaryResponse = {
  total: number;
  embedded: number;
  missing: number;
  skipped: number;
  filters: {
    languageCode: string | null;
    level: string | null;
    setId: string | null;
  };
};

type EmbeddingSummaryByLanguageLevelResponse = {
  rows: Array<{
    languageCode: string;
    level: string;
    total: number;
    embedded: number;
    missing: number;
    skipped: number;
  }>;
  filters: {
    languageCode: string | null;
    level: string | null;
    setId: string | null;
  };
};

export default function SettingsPage() {
  const qc = useQueryClient();
  const [languageRows, setLanguageRows] = useState<LanguageRow[]>([]);
  const [form, setForm] = useState<StudyForm | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [embeddingLimit, setEmbeddingLimit] = useState(200);
  const [embeddingLanguageCode, setEmbeddingLanguageCode] = useState('');
  const [embeddingLevel, setEmbeddingLevel] = useState('');
  const [embeddingSetId, setEmbeddingSetId] = useState('');
  const [embeddingMessage, setEmbeddingMessage] = useState<string | null>(null);
  const normalizedEmbeddingLanguage = embeddingLanguageCode.trim().toLowerCase();

  const languagesQuery = useQuery({
    queryKey: ['admin', 'config', 'languages'],
    queryFn: () => api<LanguageRow[]>('/config/languages'),
  });

  const studyConfigQuery = useQuery({
    queryKey: ['admin', 'config', 'study'],
    queryFn: () => api<StudyConfigResponse>('/config/study'),
  });

  const setsQuery = useQuery({
    queryKey: ['admin', 'settings', 'sets'],
    queryFn: () => api<{ items: SetOption[]; total: number }>('/admin/vocab-sets?limit=200&page=1'),
  });

  const embeddingSummaryQuery = useQuery({
    queryKey: [
      'admin',
      'vocab',
      'embeddings',
      'summary',
      normalizedEmbeddingLanguage,
      embeddingLevel,
      embeddingSetId,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      if (normalizedEmbeddingLanguage) params.set('languageCode', normalizedEmbeddingLanguage);
      if (embeddingLevel) params.set('level', embeddingLevel);
      if (embeddingSetId) params.set('setId', embeddingSetId);
      const qs = params.toString();
      return api<EmbeddingSummaryResponse>(
        `/admin/vocabulary/embeddings/summary${qs ? `?${qs}` : ''}`,
      );
    },
  });

  const embeddingByLanguageLevelQuery = useQuery({
    queryKey: [
      'admin',
      'vocab',
      'embeddings',
      'summary',
      'by-language-level',
      normalizedEmbeddingLanguage,
      embeddingLevel,
      embeddingSetId,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      if (normalizedEmbeddingLanguage) params.set('languageCode', normalizedEmbeddingLanguage);
      if (embeddingLevel) params.set('level', embeddingLevel);
      if (embeddingSetId) params.set('setId', embeddingSetId);
      const qs = params.toString();
      return api<EmbeddingSummaryByLanguageLevelResponse>(
        `/admin/vocabulary/embeddings/summary/by-language-level${qs ? `?${qs}` : ''}`,
      );
    },
  });

  useEffect(() => {
    if (!languagesQuery.data) return;
    setLanguageRows(
      languagesQuery.data.map((lang) => ({
        code: lang.code,
        label: lang.label,
        active: lang.active,
      })),
    );
  }, [languagesQuery.data]);

  useEffect(() => {
    if (!studyConfigQuery.data) return;
    setForm({
      enabledLevels: studyConfigQuery.data.enabledLevels,
      guestDailyNewWords: studyConfigQuery.data.guestDailyNewWords,
      defaultDailyNewWords: studyConfigQuery.data.defaultDailyNewWords,
      maxDailyNewWords: studyConfigQuery.data.maxDailyNewWords,
      defaultDailyReviewLimit: studyConfigQuery.data.defaultDailyReviewLimit,
      maxDailyReviewLimit: studyConfigQuery.data.maxDailyReviewLimit,
      retryDelayMinutes: studyConfigQuery.data.retryDelayMinutes,
      passCadenceInput: studyConfigQuery.data.passCadenceDays.join(', '),
      featuredSetIds: studyConfigQuery.data.featuredSetIds,
    });
  }, [studyConfigQuery.data]);

  const featuredSetsById = useMemo(() => {
    const byId = new Map<string, FeaturedSet>();
    (studyConfigQuery.data?.featuredSets ?? []).forEach((set) => byId.set(set.id, set));
    return byId;
  }, [studyConfigQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form) {
        throw new Error('Settings are not ready yet.');
      }

      const normalizedLanguages = languageRows
        .map((lang) => ({
          code: lang.code.trim().toLowerCase(),
          label: lang.label.trim() || lang.code.trim().toLowerCase(),
          active: lang.active,
        }))
        .filter((lang) => lang.code);

      if (!normalizedLanguages.length) {
        throw new Error('Add at least one language.');
      }
      if (!normalizedLanguages.some((lang) => lang.active)) {
        throw new Error('Keep at least one language active.');
      }
      if (!form.enabledLevels.length) {
        throw new Error('Select at least one CEFR level.');
      }
      if (form.defaultDailyNewWords > form.maxDailyNewWords) {
        throw new Error('Default daily words cannot exceed the max daily words.');
      }
      if (form.defaultDailyReviewLimit > form.maxDailyReviewLimit) {
        throw new Error('Default review limit cannot exceed the max review limit.');
      }

      const passCadenceDays = form.passCadenceInput
        .split(',')
        .map((part) => Number(part.trim()))
        .filter((value) => Number.isInteger(value) && value > 0);

      if (!passCadenceDays.length) {
        throw new Error('Enter at least one review cadence day, for example 1, 3, 7, 14.');
      }

      await api('/config/languages', {
        method: 'POST',
        body: JSON.stringify({ languages: normalizedLanguages }),
      });

      return api<StudyConfigResponse>('/config/study', {
        method: 'POST',
        body: JSON.stringify({
          enabledLevels: form.enabledLevels,
          guestDailyNewWords: form.guestDailyNewWords,
          defaultDailyNewWords: form.defaultDailyNewWords,
          maxDailyNewWords: form.maxDailyNewWords,
          defaultDailyReviewLimit: form.defaultDailyReviewLimit,
          maxDailyReviewLimit: form.maxDailyReviewLimit,
          retryDelayMinutes: form.retryDelayMinutes,
          passCadenceDays,
          featuredSetIds: form.featuredSetIds,
        }),
      });
    },
    onSuccess: () => {
      setSaveMessage('Curriculum settings saved.');
      qc.invalidateQueries({ queryKey: ['admin', 'config'] });
      qc.invalidateQueries({ queryKey: ['languages'] });
      qc.invalidateQueries({ queryKey: ['study-config'] });
    },
  });

  const backfillEmbeddingsMutation = useMutation({
    mutationFn: (payload: { limit: number; languageCode?: string; level?: string; setId?: string }) =>
      api<EmbeddingBackfillResponse>('/admin/vocabulary/embeddings/backfill', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (result) => {
      const appliedFilters = [
        result.filters?.languageCode ? `language=${result.filters.languageCode}` : null,
        result.filters?.level ? `level=${result.filters.level}` : null,
        result.filters?.setId ? `set=${result.filters.setId}` : null,
      ].filter(Boolean);
      const filterText = appliedFilters.length ? ` Filters: ${appliedFilters.join(', ')}.` : '';
      setEmbeddingMessage(
        `Backfill completed: requested ${result.requested}, scanned ${result.scanned}, updated ${result.updated}, skipped ${result.skipped}.${filterText}`,
      );
      qc.invalidateQueries({ queryKey: ['admin', 'vocab'] });
      qc.invalidateQueries({ queryKey: ['admin', 'vocab', 'embeddings', 'summary'] });
      qc.invalidateQueries({
        queryKey: ['admin', 'vocab', 'embeddings', 'summary', 'by-language-level'],
      });
    },
  });

  const refreshAll = () => {
    setSaveMessage(null);
    setEmbeddingMessage(null);
    qc.invalidateQueries({ queryKey: ['admin', 'config'] });
    qc.invalidateQueries({ queryKey: ['admin', 'settings', 'sets'] });
    qc.invalidateQueries({ queryKey: ['admin', 'vocab', 'embeddings', 'summary'] });
    qc.invalidateQueries({
      queryKey: ['admin', 'vocab', 'embeddings', 'summary', 'by-language-level'],
    });
  };

  if (languagesQuery.isLoading || studyConfigQuery.isLoading || setsQuery.isLoading) {
    return <LoadingState />;
  }

  if (languagesQuery.isError) {
    return <ErrorState message={(languagesQuery.error as Error).message} />;
  }
  if (studyConfigQuery.isError) {
    return <ErrorState message={(studyConfigQuery.error as Error).message} />;
  }
  if (setsQuery.isError) {
    return <ErrorState message={(setsQuery.error as Error).message} />;
  }
  if (!form) {
    return <LoadingState />;
  }

  const availableSets = setsQuery.data?.items ?? [];

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1.5}>
        <div>
          <Typography variant="h6">Curriculum controls</Typography>
          <Typography variant="body2" color="text.secondary">
            Manage active CEFR levels, learning languages, study quotas, review cadence, and featured decks.
          </Typography>
        </div>
        <Stack direction="row" spacing={1}>
          <IconButton size="small" onClick={refreshAll}>
            <RefreshIcon fontSize="small" />
          </IconButton>
          <Button variant="contained" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving…' : 'Save settings'}
          </Button>
        </Stack>
      </Stack>

      {saveMessage && <Alert severity="success">{saveMessage}</Alert>}
      {saveMutation.isError && <Alert severity="error">{(saveMutation.error as Error).message}</Alert>}

      <Card>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom>
            AI embedding maintenance
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Trigger vocabulary embedding backfill as an admin operation. This updates missing vectors used by semantic search.
          </Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', md: 'center' }}>
            <TextField
              type="number"
              label="Batch size"
              value={embeddingLimit}
              onChange={(event) => {
                const parsed = Number(event.target.value);
                if (!Number.isFinite(parsed)) return;
                setEmbeddingLimit(Math.max(1, Math.min(500, Math.floor(parsed))));
              }}
              inputProps={{ min: 1, max: 500 }}
              sx={{ width: { xs: '100%', md: 180 } }}
            />
            <TextField
              label="Language (optional)"
              value={embeddingLanguageCode}
              onChange={(event) => setEmbeddingLanguageCode(event.target.value)}
              placeholder="de"
              sx={{ width: { xs: '100%', md: 180 } }}
            />
            <TextField
              select
              label="Level (optional)"
              value={embeddingLevel}
              onChange={(event) => setEmbeddingLevel(event.target.value)}
              sx={{ width: { xs: '100%', md: 180 } }}
            >
              <MenuItem value="">Any level</MenuItem>
              {LEVELS.map((lvl) => (
                <MenuItem key={lvl} value={lvl}>
                  {lvl}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Set (optional)"
              value={embeddingSetId}
              onChange={(event) => setEmbeddingSetId(event.target.value)}
              sx={{ width: { xs: '100%', md: 260 } }}
            >
              <MenuItem value="">Any set</MenuItem>
              {availableSets.map((set) => (
                <MenuItem key={set.id} value={set.id}>
                  {set.name} ({set.languageCode})
                </MenuItem>
              ))}
            </TextField>
            <Button
              variant="contained"
              disabled={backfillEmbeddingsMutation.isPending}
              onClick={() => {
                setEmbeddingMessage(null);
                backfillEmbeddingsMutation.mutate({
                  limit: embeddingLimit,
                  ...(normalizedEmbeddingLanguage ? { languageCode: normalizedEmbeddingLanguage } : {}),
                  ...(embeddingLevel ? { level: embeddingLevel } : {}),
                  ...(embeddingSetId ? { setId: embeddingSetId } : {}),
                });
              }}
            >
              {backfillEmbeddingsMutation.isPending ? 'Running…' : 'Run embedding backfill'}
            </Button>
          </Stack>
          {embeddingSummaryQuery.isLoading && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Loading embedding summary…
            </Typography>
          )}
          {embeddingSummaryQuery.isError && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {(embeddingSummaryQuery.error as Error).message}
            </Alert>
          )}
          {embeddingByLanguageLevelQuery.isError && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {(embeddingByLanguageLevelQuery.error as Error).message}
            </Alert>
          )}
          {embeddingSummaryQuery.data && (
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mt: 2 }}>
              <Chip size="small" label={`Total: ${embeddingSummaryQuery.data.total}`} />
              <Chip size="small" color="success" label={`Embedded: ${embeddingSummaryQuery.data.embedded}`} />
              <Chip size="small" color="warning" label={`Missing: ${embeddingSummaryQuery.data.missing}`} />
              <Chip size="small" variant="outlined" label={`Skipped: ${embeddingSummaryQuery.data.skipped}`} />
            </Stack>
          )}
          {embeddingByLanguageLevelQuery.isLoading && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              Loading by language and level…
            </Typography>
          )}
          {embeddingByLanguageLevelQuery.data && (
            <TableContainer component={Paper} variant="outlined" sx={{ mt: 1.5 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Language</TableCell>
                    <TableCell>Level</TableCell>
                    <TableCell align="right">Embedded</TableCell>
                    <TableCell align="right">Missing</TableCell>
                    <TableCell align="right">Skipped</TableCell>
                    <TableCell align="right">Total</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {embeddingByLanguageLevelQuery.data.rows.length ? (
                    embeddingByLanguageLevelQuery.data.rows.map((row) => (
                      <TableRow key={`${row.languageCode}-${row.level}`}>
                        <TableCell>{row.languageCode}</TableCell>
                        <TableCell>{row.level}</TableCell>
                        <TableCell align="right">{row.embedded}</TableCell>
                        <TableCell align="right">{row.missing}</TableCell>
                        <TableCell align="right">{row.skipped}</TableCell>
                        <TableCell align="right">{row.total}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6}>
                        <Typography variant="body2" color="text.secondary" align="center">
                          No rows for the selected filters.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            Missing = approved words with no embedding. Skipped = non-approved words with no embedding.
          </Typography>
          {embeddingMessage && (
            <Alert severity="success" sx={{ mt: 2 }}>
              {embeddingMessage}
            </Alert>
          )}
          {backfillEmbeddingsMutation.isError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {(backfillEmbeddingsMutation.error as Error).message}
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom>
            CEFR levels
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Guests study the first enabled level. Registered users can only select from the enabled set below.
          </Typography>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
            {LEVELS.map((level) => {
              const selected = form.enabledLevels.includes(level);
              return (
                <Chip
                  key={level}
                  label={level}
                  color={selected ? 'primary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  onClick={() =>
                    setForm((current) =>
                      current
                        ? {
                            ...current,
                            enabledLevels: selected
                              ? current.enabledLevels.filter((item) => item !== level)
                              : [...current.enabledLevels, level].sort(
                                  (a, b) => LEVELS.indexOf(a as (typeof LEVELS)[number]) - LEVELS.indexOf(b as (typeof LEVELS)[number]),
                                ),
                          }
                        : current,
                    )
                  }
                />
              );
            })}
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom>
            Word quotas
          </Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <TextField
              fullWidth
              type="number"
              label="Guest daily words"
              value={form.guestDailyNewWords}
              onChange={(event) =>
                setForm((current) =>
                  current
                    ? { ...current, guestDailyNewWords: Number(event.target.value || current.guestDailyNewWords) }
                    : current,
                )
              }
              inputProps={{ min: 1, max: 50 }}
            />
            <TextField
              fullWidth
              type="number"
              label="Default daily words"
              value={form.defaultDailyNewWords}
              onChange={(event) =>
                setForm((current) =>
                  current
                    ? { ...current, defaultDailyNewWords: Number(event.target.value || current.defaultDailyNewWords) }
                    : current,
                )
              }
              inputProps={{ min: 1, max: 50 }}
            />
            <TextField
              fullWidth
              type="number"
              label="Max daily words"
              value={form.maxDailyNewWords}
              onChange={(event) =>
                setForm((current) =>
                  current
                    ? { ...current, maxDailyNewWords: Number(event.target.value || current.maxDailyNewWords) }
                    : current,
                )
              }
              inputProps={{ min: 1, max: 50 }}
            />
          </Stack>
          <Divider sx={{ my: 2 }} />
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <TextField
              fullWidth
              type="number"
              label="Default review limit"
              value={form.defaultDailyReviewLimit}
              onChange={(event) =>
                setForm((current) =>
                  current
                    ? { ...current, defaultDailyReviewLimit: Number(event.target.value || current.defaultDailyReviewLimit) }
                    : current,
                )
              }
              inputProps={{ min: 1, max: 200 }}
            />
            <TextField
              fullWidth
              type="number"
              label="Max review limit"
              value={form.maxDailyReviewLimit}
              onChange={(event) =>
                setForm((current) =>
                  current
                    ? { ...current, maxDailyReviewLimit: Number(event.target.value || current.maxDailyReviewLimit) }
                    : current,
                )
              }
              inputProps={{ min: 1, max: 200 }}
            />
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom>
            Review cadence
          </Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <TextField
              fullWidth
              type="number"
              label="Retry delay in minutes"
              value={form.retryDelayMinutes}
              onChange={(event) =>
                setForm((current) =>
                  current
                    ? { ...current, retryDelayMinutes: Number(event.target.value || current.retryDelayMinutes) }
                    : current,
                )
              }
              inputProps={{ min: 1, max: 1440 }}
            />
            <TextField
              fullWidth
              label="Pass cadence in days"
              value={form.passCadenceInput}
              onChange={(event) =>
                setForm((current) => (current ? { ...current, passCadenceInput: event.target.value } : current))
              }
              helperText="Comma-separated values. Example: 1, 3, 7, 14"
            />
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
            <Typography variant="subtitle1">Learning languages</Typography>
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() =>
                setLanguageRows((current) => [...current, { code: '', label: '', active: true }])
              }
            >
              Add language
            </Button>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Active languages appear in the learning language selector in the study app. UI locales remain limited to shipped translations.
          </Typography>
          <Stack spacing={1.5}>
            {languageRows.map((lang, index) => (
              <Stack key={`${lang.code || 'new'}-${index}`} direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
                <TextField
                  fullWidth
                  label="Code"
                  placeholder="de"
                  value={lang.code}
                  onChange={(event) =>
                    setLanguageRows((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, code: event.target.value } : item,
                      ),
                    )
                  }
                />
                <TextField
                  fullWidth
                  label="Label"
                  placeholder="German"
                  value={lang.label}
                  onChange={(event) =>
                    setLanguageRows((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, label: event.target.value } : item,
                      ),
                    )
                  }
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={lang.active}
                      onChange={(event) =>
                        setLanguageRows((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, active: event.target.checked } : item,
                          ),
                        )
                      }
                    />
                  }
                  label="Active"
                  sx={{ minWidth: 110 }}
                />
              </Stack>
            ))}
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" gutterBottom>
            Featured decks
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            These sets are highlighted in the learner app and can be selected as focused study decks.
          </Typography>
          <Stack spacing={1.25}>
            {availableSets.map((set) => {
              const checked = form.featuredSetIds.includes(set.id);
              const featuredSummary = featuredSetsById.get(set.id);
              return (
                <Card key={set.id} variant="outlined">
                  <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                    <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1.5}>
                      <div>
                        <Typography variant="subtitle2">{set.name}</Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {set.slug} • {set.languageCode}
                          {set.levelHint ? ` • ${set.levelHint}` : ''}
                          {` • ${set._count.items} items`}
                        </Typography>
                        {featuredSummary?.description && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                            {featuredSummary.description}
                          </Typography>
                        )}
                      </div>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={checked}
                            onChange={(event) =>
                              setForm((current) =>
                                current
                                  ? {
                                      ...current,
                                      featuredSetIds: event.target.checked
                                        ? [...current.featuredSetIds, set.id]
                                        : current.featuredSetIds.filter((id) => id !== set.id),
                                    }
                                  : current,
                              )
                            }
                          />
                        }
                        label={checked ? 'Featured' : 'Not featured'}
                      />
                    </Stack>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
