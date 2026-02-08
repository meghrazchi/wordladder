import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/fetcher';
import {
  Chip,
  Divider,
  IconButton,
  Stack,
  Typography,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Pagination,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import BlockIcon from '@mui/icons-material/Block';
import SendIcon from '@mui/icons-material/Send';
import DeleteIcon from '@mui/icons-material/Delete';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';

export default function UsersPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', page],
    queryFn: () => api<{ items: any[]; total: number }>(`/admin/users?limit=${pageSize}&page=${page}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });

  const resendMutation = useMutation({
    mutationFn: (id: string) => api(`/admin/users/${id}/resend-verification`, { method: 'POST' }),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      api(`/admin/users/${id}/delete`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users', page] }),
  });
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  if (usersQuery.isLoading) return <LoadingState />;
  if (usersQuery.isError) return <ErrorState message={(usersQuery.error as Error).message} />;

  const total = usersQuery.data?.total ?? 0;
  const items = usersQuery.data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h6">Users</Typography>
        <IconButton size="small" onClick={() => qc.invalidateQueries({ queryKey: ['admin', 'users'] })}>
          <RefreshIcon fontSize="small" />
        </IconButton>
      </Stack>
      <Divider />

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Registered</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length ? (
              items.map((u) => (
                <TableRow key={u.id} hover>
                  <TableCell>{u.firstName || u.lastName ? `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() : '—'}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>
                    <Chip size="small" label={u.role} color={u.role === 'ADMIN' ? 'secondary' : 'default'} />
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={u.status}
                      color={u.status === 'ACTIVE' ? 'success' : u.status === 'PENDING_VERIFICATION' ? 'warning' : 'default'}
                    />
                  </TableCell>
                  <TableCell>
                    {u.createdAt
                      ? new Date(u.createdAt).toLocaleDateString('en-CA').replace(/-/g, '/')
                      : '—'}
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} justifyContent="flex-end">
                      <Tooltip title="Activate">
                        <span>
                          <IconButton
                            size="small"
                            onClick={() => statusMutation.mutate({ id: u.id, status: 'ACTIVE' })}
                            disabled={statusMutation.isPending}
                          >
                            <CheckCircleIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Disable">
                        <span>
                          <IconButton
                            size="small"
                            onClick={() => statusMutation.mutate({ id: u.id, status: 'DISABLED' })}
                            disabled={statusMutation.isPending}
                          >
                            <BlockIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Resend verification">
                        <span>
                          <IconButton
                            size="small"
                            onClick={() => resendMutation.mutate(u.id)}
                            disabled={resendMutation.isPending}
                          >
                            <SendIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Delete user">
                        <span>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setPendingDelete(u.id)}
                            disabled={deleteMutation.isPending}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5}>
                  <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 3 }}>
                    No users found.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="body2" color="text.secondary">
          Total: {total.toLocaleString()}
        </Typography>
        <Pagination
          page={page}
          count={pageCount}
          onChange={(_, val) => setPage(val)}
          size="small"
          siblingCount={0}
        />
      </Stack>

      <Dialog open={!!pendingDelete} onClose={() => setPendingDelete(null)}>
        <DialogTitle>Delete user</DialogTitle>
        <DialogContent>
          <DialogContentText>Are you sure you want to delete this user? This cannot be undone.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              if (pendingDelete) deleteMutation.mutate(pendingDelete);
              setPendingDelete(null);
            }}
            disabled={deleteMutation.isPending}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
