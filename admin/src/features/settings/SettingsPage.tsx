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
  Stack,
  Switch,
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

export default function SettingsPage() {
  const qc = useQueryClient();
  const [languageRows, setLanguageRows] = useState<LanguageRow[]>([]);
  const [form, setForm] = useState<StudyForm | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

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

  const refreshAll = () => {
    setSaveMessage(null);
    qc.invalidateQueries({ queryKey: ['admin', 'config'] });
    qc.invalidateQueries({ queryKey: ['admin', 'settings', 'sets'] });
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
