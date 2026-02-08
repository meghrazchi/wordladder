import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import {
  Box,
  Button,
  Divider,
  IconButton,
  Stack,
  TextField,
  Typography,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  Paper,
  Pagination,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import { useState } from 'react';
import BackButton from '../../components/common/BackButton';

export default function VocabSetsPage({ onAdd, onEdit, onBack }: { onAdd?: () => void; onEdit?: (id: string) => void; onBack?: () => void }) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);

  const setsQuery = useQuery({
    queryKey: ['admin', 'sets', page],
    queryFn: () => api<{ items: any[]; total: number }>(`/admin/vocab-sets?limit=20&page=${page}`),
  });

  const createSetMutation = useMutation({
    mutationFn: (body: any) =>
      api(`/admin/vocab-sets`, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'sets'] });
    },
  });

  const deleteSetMutation = useMutation({
    mutationFn: (id: string) => api(`/admin/vocab-sets/${id}/delete`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'sets'] }),
  });

  if (setsQuery.isLoading) return <LoadingState />;
  if (setsQuery.isError) return <ErrorState message={(setsQuery.error as Error).message} />;

  const sets = setsQuery.data?.items ?? [];
  const total = setsQuery.data?.total ?? 0;

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Stack direction="row" spacing={1} alignItems="center">
          {onBack && <BackButton onClick={onBack} />}
          <Typography variant="h6">Vocabulary Sets</Typography>
        </Stack>
        <Stack direction="row" spacing={1}>
          {onAdd && (
            <Button size="small" variant="contained" onClick={onAdd}>
              Add set
            </Button>
          )}
          <IconButton size="small" onClick={() => qc.invalidateQueries({ queryKey: ['admin', 'sets'] })}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>
      <Divider />

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Slug</TableCell>
              <TableCell>Language</TableCell>
              <TableCell>Level hint</TableCell>
              <TableCell align="right">Items</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sets.length ? sets.map((s) => (
              <TableRow key={s.id} hover>
                <TableCell>{s.name}</TableCell>
                <TableCell>{s.slug}</TableCell>
                <TableCell>{s.languageCode}</TableCell>
                <TableCell>{s.levelHint ?? '—'}</TableCell>
                <TableCell align="right">{s._count.items}</TableCell>
                <TableCell align="right">
                  <Stack direction="row" spacing={1} justifyContent="flex-end">
                    {onEdit && (
                      <Button
                        size="small"
                        onClick={() => {
                          localStorage.setItem('admin_vocab_set_id', s.id);
                          onEdit(s.id);
                        }}
                      >
                        Edit
                      </Button>
                    )}
                    <Button
                      size="small"
                      color="error"
                      onClick={() => deleteSetMutation.mutate(s.id)}
                      disabled={deleteSetMutation.isPending}
                    >
                      Delete
                    </Button>
                  </Stack>
                </TableCell>
              </TableRow>
            )) : (
              <TableRow>
                <TableCell colSpan={6}>
                  <Typography variant="body2" color="text.secondary" align="center">
                    No sets found.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="body2" color="text.secondary">
          Total: {total}
        </Typography>
        <Pagination page={page} onChange={(_, val) => setPage(val)} count={Math.max(1, Math.ceil(total / 20))} size="small" />
      </Stack>

    </Stack>
  );
}
