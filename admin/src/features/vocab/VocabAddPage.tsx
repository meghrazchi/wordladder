import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import { Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useEffect } from 'react';
import BackButton from '../../components/common/BackButton';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export default function VocabAddPage() {
  const qc = useQueryClient();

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

  useEffect(() => {
    (window as any)._adminVocabBack = () => {
      localStorage.setItem('admin_view', 'vocab');
      window.location.reload();
    };
  }, []);

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Add vocabulary
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          New entries start in the moderation queue and are not visible in the study app until approved.
        </Typography>
        <BackButton onClick={() => (window as any)._adminVocabBack?.()} sx={{ mb: 2 }} />
        <Stack
          spacing={1}
          component="form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget as any;
            const payload = {
              languageCode: form.languageCode.value.trim(),
              word: form.word.value.trim(),
              lemma: form.lemma.value.trim() || form.word.value.trim(),
              rank: Number(form.rank.value),
              level: form.level.value,
              pos: 'NOUN',
              grammar: form.grammar.value,
              example: form.example.value,
              notes: form.notes.value,
            };
            upsertMutation.mutate(payload);
            form.reset();
          }}
        >
          <TextField name="languageCode" label="Language code" size="small" required />
          <TextField name="word" label="Word" size="small" required />
          <TextField name="lemma" label="Lemma" size="small" />
          <TextField name="rank" label="Rank" type="number" size="small" required />
          <TextField select name="level" label="Level" size="small" defaultValue="A1">
            {LEVELS.map((lvl) => (
              <MenuItem key={lvl} value={lvl}>
                {lvl}
              </MenuItem>
            ))}
          </TextField>
          <TextField name="grammar" label="Grammar" size="small" />
          <TextField name="example" label="Example" size="small" multiline minRows={2} />
          <TextField name="notes" label="Notes" size="small" multiline minRows={2} />
          <Button type="submit" variant="contained" disabled={upsertMutation.isPending}>
            Add
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
