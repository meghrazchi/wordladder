import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import { Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import { useState, useEffect } from 'react';
import BackButton from '../../components/common/BackButton';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export default function VocabEditPage() {
  // Not using actual router params; rely on localStorage for id
  const qc = useQueryClient();
  const [id, setId] = useState<string | null>(null);
  const [onBack, setOnBack] = useState<(() => void) | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('admin_vocab_edit_id');
    if (stored) setId(stored);
    const backRef = (window as any)._adminVocabBack as (() => void) | undefined;
    if (backRef) setOnBack(() => backRef);
    else setOnBack(() => () => {
      localStorage.setItem('admin_view', 'vocab');
      window.location.reload();
    });
  }, []);

  const vocabQuery = useQuery({
    queryKey: ['admin', 'vocab', id],
    queryFn: () => api<any>(`/admin/vocabulary/${id}`),
    enabled: !!id,
  });

  const upsertMutation = useMutation({
    mutationFn: (body: any) =>
      api(`/admin/vocabulary`, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'vocab'] });
    },
  });

  if (!id) return <ErrorState message="No vocabulary selected" />;
  if (vocabQuery.isLoading) return <LoadingState />;
  if (vocabQuery.isError) return <ErrorState message={(vocabQuery.error as Error).message} />;
  const vocab = vocabQuery.data;

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Edit vocabulary
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Publishing is controlled in the moderation queue. Edits here change the saved content only.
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
              languageCode: form.languageCode.value.trim(),
              word: form.word.value.trim(),
              lemma: form.lemma.value.trim(),
              rank: Number(form.rank.value),
              level: form.level.value,
              pos: vocab.pos,
              grammar: form.grammar.value,
              example: form.example.value,
              notes: form.notes.value,
            };
            upsertMutation.mutate(payload);
          }}
        >
          <TextField name="languageCode" label="Language code" size="small" defaultValue={vocab.languageCode} required />
          <TextField name="word" label="Word" size="small" defaultValue={vocab.word} required />
          <TextField name="lemma" label="Lemma" size="small" defaultValue={vocab.lemma} />
          <TextField name="rank" label="Rank" type="number" size="small" defaultValue={vocab.rank} required />
          <TextField select name="level" label="Level" size="small" defaultValue={vocab.level}>
            {LEVELS.map((lvl) => (
              <MenuItem key={lvl} value={lvl}>
                {lvl}
              </MenuItem>
            ))}
          </TextField>
          <TextField name="grammar" label="Grammar" size="small" defaultValue={vocab.grammar ?? ''} />
          <TextField name="example" label="Example" size="small" defaultValue={vocab.example ?? ''} multiline minRows={2} />
          <TextField name="notes" label="Notes" size="small" defaultValue={vocab.notes ?? ''} multiline minRows={2} />
          <Button type="submit" variant="contained" disabled={upsertMutation.isPending}>
            Save
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
