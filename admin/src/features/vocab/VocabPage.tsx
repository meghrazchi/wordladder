import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/fetcher';
import {
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  IconButton,
  Tooltip,
  Stack,
  TextField,
  Typography,
  MenuItem,
  Pagination,
  FormControl,
  InputLabel,
  Select,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export default function VocabPage({
  onEdit,
  onAdd,
  onManageSets,
}: {
  onEdit?: (id: string) => void;
  onAdd?: () => void;
  onManageSets?: () => void;
}) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [languageCode, setLanguageCode] = useState('');
  const [level, setLevel] = useState('');
  const [filterSetId, setFilterSetId] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const vocabQuery = useQuery({
    queryKey: ['admin', 'vocab', page, languageCode, level, filterSetId],
    queryFn: () =>
      api<{ items: any[]; total: number }>(
        `/admin/vocabulary?limit=20&page=${page}` +
          (languageCode ? `&languageCode=${encodeURIComponent(languageCode)}` : '') +
          (level ? `&level=${encodeURIComponent(level)}` : '') +
          (filterSetId ? `&setId=${encodeURIComponent(filterSetId)}` : ''),
      ),
  });

  const setsQuery = useQuery({
    queryKey: ['admin', 'sets'],
    queryFn: () => api<{ items: any[]; total: number }>('/admin/vocab-sets?limit=50'),
  });

  const deleteVocabMutation = useMutation({
    mutationFn: (id: string) => api(`/admin/vocabulary/${id}/delete`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'vocab'] }),
  });

  if (vocabQuery.isLoading || setsQuery.isLoading) return <LoadingState />;
  if (vocabQuery.isError) return <ErrorState message={(vocabQuery.error as Error).message} />;
  if (setsQuery.isError) return <ErrorState message={(setsQuery.error as Error).message} />;

  return (
    <Stack spacing={2}>
      <PaperSection
        title="Vocabulary"
        onRefresh={() => qc.invalidateQueries({ queryKey: ['admin', 'vocab'] })}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} mt={1}>
          <Typography variant="body2" color="text.secondary">
            Total: {vocabQuery.data?.total ?? 0}
          </Typography>
          <Stack direction="row" spacing={1}>
            {onAdd && (
              <Button size="small" variant="contained" onClick={onAdd}>
                Add vocabulary
              </Button>
            )}
            {onManageSets && (
              <Button size="small" variant="outlined" onClick={onManageSets}>
                Manage sets
              </Button>
            )}
          </Stack>
        </Stack>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>
                  <Stack direction="column" spacing={0.5}>
                    <Typography variant="caption">Rank</Typography>
                  </Stack>
                </TableCell>
                <TableCell>Word</TableCell>
                <TableCell>
                  <Stack spacing={0.5}>
                    <Typography variant="caption">Language</Typography>
                    <TextField
                      size="small"
                      variant="outlined"
                      placeholder="code"
                      value={languageCode}
                      onChange={(e) => {
                        setPage(1);
                        setLanguageCode(e.target.value.trim());
                      }}
                      inputProps={{ style: { fontSize: 12, padding: '6px 8px' } }}
                    />
                  </Stack>
                </TableCell>
                <TableCell>
                  <Stack spacing={0.5}>
                    <Typography variant="caption">Level</Typography>
                    <FormControl size="small" fullWidth>
                      <Select
                        value={level}
                        onChange={(e) => {
                          setPage(1);
                          setLevel(e.target.value);
                        }}
                        displayEmpty
                        sx={{ '& .MuiSelect-select': { py: 0.5, fontSize: 12 } }}
                      >
                        <MenuItem value="">All</MenuItem>
                        {LEVELS.map((lvl) => (
                          <MenuItem key={lvl} value={lvl}>
                            {lvl}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                </TableCell>
                <TableCell>
                  <Stack spacing={0.5}>
                    <Typography variant="caption">Set</Typography>
                    <FormControl size="small" fullWidth>
                      <Select
                        value={filterSetId}
                        onChange={(e) => {
                          setPage(1);
                          setFilterSetId(e.target.value);
                        }}
                        displayEmpty
                        sx={{ '& .MuiSelect-select': { py: 0.5, fontSize: 12 } }}
                      >
                        <MenuItem value="">All</MenuItem>
                        {setsQuery.data?.items.map((s) => (
                          <MenuItem key={s.id} value={s.id}>
                            {s.name} ({s.languageCode})
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                </TableCell>
                <TableCell>Example</TableCell>
                <TableCell>Notes</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {vocabQuery.data?.items.length ? vocabQuery.data.items.map((v) => (
                <TableRow key={v.id} hover>
                  <TableCell>{v.rank}</TableCell>
                  <TableCell>{v.word}</TableCell>
                  <TableCell>{v.languageCode}</TableCell>
                  <TableCell>{v.level}</TableCell>
                  <TableCell>{filterSetId ? '✓' : '—'}</TableCell>
                  <TableCell sx={{ maxWidth: 200 }}>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {v.example ?? '—'}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ maxWidth: 200 }}>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {v.notes ?? '—'}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                      {onEdit && (
                        <Tooltip title="Edit">
                          <span>
                            <IconButton size="small" onClick={() => onEdit(v.id)}>
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                      <Tooltip title="Delete">
                        <span>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setPendingDelete(v.id)}
                            disabled={deleteVocabMutation.isPending}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={8}>
                    <Typography variant="body2" color="text.secondary" align="center">
                      No vocabulary found for the selected filters.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <Stack direction="row" justifyContent="space-between" alignItems="center" mt={2}>
          <Typography variant="body2" color="text.secondary">
            Total: {vocabQuery.data?.total ?? 0}
          </Typography>
          <Pagination
            page={page}
            onChange={(_, val) => setPage(val)}
            count={Math.max(1, Math.ceil((vocabQuery.data?.total ?? 0) / 20))}
            size="small"
          />
        </Stack>

      </PaperSection>
      <Dialog open={!!pendingDelete} onClose={() => setPendingDelete(null)}>
        <DialogTitle>Delete vocabulary</DialogTitle>
        <DialogContent>
          <DialogContentText>Are you sure you want to delete this vocabulary entry? This cannot be undone.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              if (pendingDelete) deleteVocabMutation.mutate(pendingDelete);
              setPendingDelete(null);
            }}
            disabled={deleteVocabMutation.isPending}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function PaperSection({
  title,
  onRefresh,
  children,
}: {
  title: string;
  onRefresh?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
          <Typography variant="h6">{title}</Typography>
          {onRefresh && (
            <IconButton size="small" onClick={onRefresh}>
              <RefreshIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
        <Divider />
        {children}
      </CardContent>
    </Card>
  );
}
