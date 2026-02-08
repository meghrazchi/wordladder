import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import { Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import { useEffect, useState } from 'react';
import BackButton from '../../components/common/BackButton';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export default function VocabSetEditPage() {
  const qc = useQueryClient();
  const [id, setId] = useState<string | null>(null);
  const [onBack, setOnBack] = useState<(() => void) | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('admin_vocab_set_id');
    if (stored) setId(stored);
    const backRef = (window as any)._adminVocabSetBack as (() => void) | undefined;
    setOnBack(() => backRef ?? (() => { localStorage.setItem('admin_view', 'vocabSets'); window.location.reload(); }));
  }, []);

  const setQuery = useQuery({
    queryKey: ['admin', 'set', id],
    queryFn: () => api<any>(`/admin/vocab-sets/${id}`),
    enabled: !!id,
  });

  const upsert = useMutation({
    mutationFn: (body: any) =>
      api(`/admin/vocab-sets`, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'sets'] }),
  });

  const isEdit = !!id;
  if (setQuery.isLoading && isEdit) return <LoadingState />;
  if (setQuery.isError && isEdit) return <ErrorState message={(setQuery.error as Error).message} />;

  const data = isEdit ? setQuery.data : { languageCode: '', name: '', slug: '', levelHint: '', description: '' };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          {isEdit ? 'Edit set' : 'Add set'}
        </Typography>
        {onBack && <BackButton onClick={onBack} sx={{ mb: 2 }} />}
        <Stack
          spacing={1}
          component="form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget as any;
            const payload = {
              id,
              name: form.name.value.trim(),
              languageCode: form.languageCode.value.trim(),
              slug: form.slug.value.trim() || undefined,
              levelHint: form.levelHint.value || undefined,
              description: form.description.value,
            };
            upsert.mutate(payload);
          }}
        >
          <TextField name="name" label="Name" size="small" defaultValue={data?.name ?? ''} required />
          <TextField name="languageCode" label="Language code" size="small" defaultValue={data?.languageCode ?? ''} required />
          <TextField name="slug" label="Slug (optional)" size="small" defaultValue={data?.slug ?? ''} />
          <TextField select name="levelHint" label="Level hint" size="small" defaultValue={data?.levelHint ?? ''}>
            <MenuItem value="">None</MenuItem>
            {LEVELS.map((lvl) => (
              <MenuItem key={lvl} value={lvl}>
                {lvl}
              </MenuItem>
            ))}
          </TextField>
          <TextField name="description" label="Description" size="small" defaultValue={data?.description ?? ''} multiline minRows={2} />
          <Button type="submit" variant="contained" disabled={upsert.isPending}>
            Save set
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
