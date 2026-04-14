import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api } from '../../lib/fetcher';
import {
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  IconButton,
  MenuItem,
  Pagination,
  Paper,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import BlockIcon from '@mui/icons-material/Block';
import SendIcon from '@mui/icons-material/Send';
import DeleteIcon from '@mui/icons-material/Delete';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import EditIcon from '@mui/icons-material/Edit';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';

type UsersSummary = {
  total: number;
  active: number;
  pendingVerification: number;
  disabled: number;
  converted: number;
  authMethods: {
    password: number;
    google: number;
    hybrid: number;
  };
  progressRows: number;
  rewardTotals: {
    activityPoints: number;
    aiTokens: number;
  };
};

type UserItem = {
  id: string;
  email: string;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  role: string;
  status: string;
  createdAt?: string | null;
  registeredAt?: string | null;
  lastLoginAt?: string | null;
  convertedFromGuestId?: string | null;
  convertedAt?: string | null;
  progressCount: number;
  authMethod: 'PASSWORD' | 'GOOGLE' | 'HYBRID' | 'UNKNOWN';
  activityPoints: number;
  aiTokens: number;
};

type UsersResponse = {
  items: UserItem[];
  total: number;
};

type EditUserForm = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'USER' | 'ADMIN';
  password: string;
  confirmPassword: string;
  initialFirstName: string;
  initialLastName: string;
  initialRole: 'USER' | 'ADMIN';
};

type GrantTokensForm = {
  id: string;
  email: string;
  tokens: number;
  reason: string;
};

export default function UsersPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [authMethodFilter, setAuthMethodFilter] = useState('');
  const [convertedOnly, setConvertedOnly] = useState(false);
  const [editForm, setEditForm] = useState<EditUserForm | null>(null);
  const [grantForm, setGrantForm] = useState<GrantTokensForm | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [pendingReset, setPendingReset] = useState<string | null>(null);
  const pageSize = 20;

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('limit', String(pageSize));
    params.set('page', String(page));
    if (search.trim()) params.set('q', search.trim());
    if (statusFilter) params.set('status', statusFilter);
    if (authMethodFilter) params.set('authMethod', authMethodFilter);
    if (convertedOnly) params.set('convertedOnly', 'true');
    return params.toString();
  }, [authMethodFilter, convertedOnly, page, search, statusFilter]);

  const summaryQuery = useQuery({
    queryKey: ['admin', 'users', 'summary'],
    queryFn: () => api<UsersSummary>('/admin/users/summary'),
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', page, search, statusFilter, authMethodFilter, convertedOnly],
    queryFn: () => api<UsersResponse>(`/admin/users?${queryString}`),
  });

  const refreshUsers = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
      qc.invalidateQueries({ queryKey: ['admin', 'users', 'summary'] }),
    ]);
  };

  const editMutation = useMutation({
    mutationFn: (payload: EditUserForm) => {
      const body: Record<string, string> = {};
      if (normalizeEditableName(payload.firstName) !== normalizeEditableName(payload.initialFirstName)) {
        body.firstName = payload.firstName;
      }
      if (normalizeEditableName(payload.lastName) !== normalizeEditableName(payload.initialLastName)) {
        body.lastName = payload.lastName;
      }
      if (payload.role !== payload.initialRole) {
        body.role = payload.role;
      }
      if (payload.password) {
        body.password = payload.password;
      }

      return api(`/admin/users/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    },
    onSuccess: async () => {
      setEditForm(null);
      await refreshUsers();
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: refreshUsers,
  });

  const resendMutation = useMutation({
    mutationFn: (id: string) => api(`/admin/users/${id}/resend-verification`, { method: 'POST' }),
  });

  const resetMutation = useMutation({
    mutationFn: (id: string) =>
      api<{ message: string; deletedCount: number }>(`/admin/users/${id}/reset-progress`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: refreshUsers,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      api(`/admin/users/${id}/delete`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: refreshUsers,
  });

  const grantTokensMutation = useMutation({
    mutationFn: (payload: GrantTokensForm) =>
      api(`/admin/users/${payload.id}/ai-tokens/grant`, {
        method: 'POST',
        body: JSON.stringify({
          tokens: payload.tokens,
          reason: payload.reason.trim() || undefined,
        }),
      }),
    onSuccess: async () => {
      setGrantForm(null);
      await refreshUsers();
    },
  });

  if (summaryQuery.isLoading || usersQuery.isLoading) return <LoadingState />;
  if (summaryQuery.isError) return <ErrorState message={(summaryQuery.error as Error).message} />;
  if (usersQuery.isError) return <ErrorState message={(usersQuery.error as Error).message} />;

  const total = usersQuery.data?.total ?? 0;
  const items = usersQuery.data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const nameValidationMessage = getNameValidationMessage(editForm);
  const passwordValidationMessage = getPasswordValidationMessage(editForm);
  const hasFormChanges = hasEditFormChanges(editForm);
  const grantTokensValue = Number(grantForm?.tokens ?? 0);
  const grantTokensInvalid =
    !Number.isInteger(grantTokensValue) || grantTokensValue < 1 || grantTokensValue > 10000;

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <SummaryCard label="Total users" value={summaryQuery.data?.total ?? 0} />
        <SummaryCard label="Converted" value={summaryQuery.data?.converted ?? 0} />
        <SummaryCard label="Google sign-ins" value={summaryQuery.data?.authMethods.google ?? 0} />
        <SummaryCard label="Progress rows" value={summaryQuery.data?.progressRows ?? 0} />
        <SummaryCard
          label="Activity points"
          value={summaryQuery.data?.rewardTotals.activityPoints ?? 0}
        />
        <SummaryCard label="AI tokens" value={summaryQuery.data?.rewardTotals.aiTokens ?? 0} />
      </Stack>

      <Card>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
            <div>
              <Typography variant="h6">Users</Typography>
              <Typography variant="body2" color="text.secondary">
                Search accounts, inspect auth method, review guest conversions, and reset study progress.
              </Typography>
            </div>
            <IconButton size="small" onClick={refreshUsers}>
              <RefreshIcon fontSize="small" />
            </IconButton>
          </Stack>
          <Divider sx={{ mb: 2 }} />

          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} mb={2}>
            <TextField
              size="small"
              label="Search users"
              placeholder="name, email, guest id"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              sx={{ minWidth: { md: 260 } }}
            />
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <Select
                displayEmpty
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
              >
                <MenuItem value="">All statuses</MenuItem>
                <MenuItem value="ACTIVE">Active</MenuItem>
                <MenuItem value="PENDING_VERIFICATION">Pending verification</MenuItem>
                <MenuItem value="DISABLED">Disabled</MenuItem>
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 160 }}>
              <Select
                displayEmpty
                value={authMethodFilter}
                onChange={(event) => {
                  setPage(1);
                  setAuthMethodFilter(event.target.value);
                }}
              >
                <MenuItem value="">All auth methods</MenuItem>
                <MenuItem value="PASSWORD">Password</MenuItem>
                <MenuItem value="GOOGLE">Google</MenuItem>
                <MenuItem value="HYBRID">Hybrid</MenuItem>
              </Select>
            </FormControl>
            <FormControlLabel
              control={
                <Switch
                  checked={convertedOnly}
                  onChange={(event) => {
                    setPage(1);
                    setConvertedOnly(event.target.checked);
                  }}
                />
              }
              label="Converted only"
            />
          </Stack>

          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>User</TableCell>
                  <TableCell>Auth</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Conversion</TableCell>
                  <TableCell>Progress</TableCell>
                  <TableCell>Points</TableCell>
                  <TableCell>AI tokens</TableCell>
                  <TableCell>Last login</TableCell>
                  <TableCell>Registered</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.length ? (
                  items.map((user) => (
                    <TableRow key={user.id} hover>
                      <TableCell sx={{ minWidth: 220 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {formatUserName(user)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {user.email}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={formatAuthMethod(user.authMethod)}
                          color={
                            user.authMethod === 'GOOGLE'
                              ? 'info'
                              : user.authMethod === 'HYBRID'
                                ? 'secondary'
                                : 'default'
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={user.role}
                          color={user.role === 'ADMIN' ? 'secondary' : 'default'}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={user.status}
                          color={
                            user.status === 'ACTIVE'
                              ? 'success'
                              : user.status === 'PENDING_VERIFICATION'
                                ? 'warning'
                                : 'default'
                          }
                        />
                      </TableCell>
                      <TableCell sx={{ minWidth: 180 }}>
                        {user.convertedFromGuestId ? (
                          <Stack spacing={0.25}>
                            <Chip size="small" label="Guest converted" color="primary" />
                            <Typography variant="caption" color="text.secondary">
                              {user.convertedFromGuestId}
                            </Typography>
                          </Stack>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            Direct signup
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{user.progressCount}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{user.activityPoints.toLocaleString()}</Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={user.aiTokens > 0 ? 'primary' : 'default'}
                          label={user.aiTokens.toLocaleString()}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {formatDateTime(user.lastLoginAt)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {formatDateTime(user.registeredAt ?? user.createdAt)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="Edit user">
                            <span>
                              <IconButton
                                size="small"
                                onClick={() => {
                                  editMutation.reset();
                                  setEditForm({
                                    id: user.id,
                                    email: user.email,
                                    firstName: user.firstName ?? '',
                                    lastName: user.lastName ?? '',
                                    role: user.role === 'ADMIN' ? 'ADMIN' : 'USER',
                                    password: '',
                                    confirmPassword: '',
                                    initialFirstName: user.firstName ?? '',
                                    initialLastName: user.lastName ?? '',
                                    initialRole: user.role === 'ADMIN' ? 'ADMIN' : 'USER',
                                  });
                                }}
                                disabled={editMutation.isPending}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Activate">
                            <span>
                              <IconButton
                                size="small"
                                onClick={() => statusMutation.mutate({ id: user.id, status: 'ACTIVE' })}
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
                                onClick={() => statusMutation.mutate({ id: user.id, status: 'DISABLED' })}
                                disabled={statusMutation.isPending}
                              >
                                <BlockIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Reset progress">
                            <span>
                              <IconButton
                                size="small"
                                color="warning"
                                onClick={() => setPendingReset(user.id)}
                                disabled={resetMutation.isPending}
                              >
                                <RestartAltIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Grant AI tokens">
                            <span>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => {
                                  grantTokensMutation.reset();
                                  setGrantForm({
                                    id: user.id,
                                    email: user.email,
                                    tokens: 25,
                                    reason: '',
                                  });
                                }}
                                disabled={grantTokensMutation.isPending}
                              >
                                <AddCircleOutlineIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Resend verification">
                            <span>
                              <IconButton
                                size="small"
                                onClick={() => resendMutation.mutate(user.id)}
                                disabled={resendMutation.isPending || user.status !== 'PENDING_VERIFICATION'}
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
                                onClick={() => setPendingDelete(user.id)}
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
                    <TableCell colSpan={11}>
                      <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 3 }}>
                        No users found for the current filters.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>

          <Stack direction="row" justifyContent="space-between" alignItems="center" mt={2}>
            <Typography variant="body2" color="text.secondary">
              Total: {total.toLocaleString()}
            </Typography>
            <Pagination
              page={page}
              count={pageCount}
              onChange={(_, value) => setPage(value)}
              size="small"
              siblingCount={0}
            />
          </Stack>
        </CardContent>
      </Card>

      <Dialog
        open={!!editForm}
        onClose={() => {
          editMutation.reset();
          setEditForm(null);
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Edit user</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Email"
              value={editForm?.email ?? ''}
              disabled
              fullWidth
            />
            <TextField
              label="First name"
              value={editForm?.firstName ?? ''}
              onChange={(event) =>
                setEditForm((current) =>
                  current
                    ? {
                        ...current,
                        firstName: event.target.value,
                      }
                    : current,
                )
              }
              fullWidth
            />
            <TextField
              label="Last name"
              value={editForm?.lastName ?? ''}
              onChange={(event) =>
                setEditForm((current) =>
                  current
                    ? {
                        ...current,
                        lastName: event.target.value,
                      }
                    : current,
                )
              }
              fullWidth
            />
            <FormControl fullWidth>
              <Select
                value={editForm?.role ?? 'USER'}
                onChange={(event) =>
                  setEditForm((current) =>
                    current
                      ? {
                          ...current,
                          role: event.target.value as EditUserForm['role'],
                        }
                      : current,
                  )
                }
              >
                <MenuItem value="USER">User</MenuItem>
                <MenuItem value="ADMIN">Admin</MenuItem>
              </Select>
            </FormControl>
            <TextField
              label="New password"
              type="password"
              value={editForm?.password ?? ''}
              onChange={(event) =>
                setEditForm((current) =>
                  current
                    ? {
                        ...current,
                        password: event.target.value,
                      }
                    : current,
                )
              }
              helperText="Leave blank to keep the current password."
              fullWidth
            />
            <TextField
              label="Confirm new password"
              type="password"
              value={editForm?.confirmPassword ?? ''}
              onChange={(event) =>
                setEditForm((current) =>
                  current
                    ? {
                        ...current,
                        confirmPassword: event.target.value,
                      }
                    : current,
                )
              }
              fullWidth
            />
            {nameValidationMessage ? (
              <Typography variant="body2" color="error">
                {nameValidationMessage}
              </Typography>
            ) : null}
            {passwordValidationMessage ? (
              <Typography variant="body2" color="error">
                {passwordValidationMessage}
              </Typography>
            ) : null}
            {!nameValidationMessage && !passwordValidationMessage && editForm && !hasFormChanges ? (
              <Typography variant="body2" color="text.secondary">
                No changes to save.
              </Typography>
            ) : null}
            {editMutation.isError ? (
              <Typography variant="body2" color="error">
                {(editMutation.error as Error).message}
              </Typography>
            ) : null}
            <Typography variant="caption" color="text.secondary">
              Role changes take effect immediately for access checks. If you set a new password, existing refresh tokens are revoked. An admin cannot remove the last remaining admin account.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              editMutation.reset();
              setEditForm(null);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              if (editForm) {
                editMutation.mutate(editForm);
              }
            }}
            disabled={
              editMutation.isPending ||
              !editForm ||
              Boolean(nameValidationMessage) ||
              Boolean(passwordValidationMessage) ||
              !hasFormChanges
            }
          >
            Save changes
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={!!grantForm}
        onClose={() => {
          grantTokensMutation.reset();
          setGrantForm(null);
        }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Grant AI tokens</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField label="User" value={grantForm?.email ?? ''} disabled fullWidth />
            <TextField
              type="number"
              label="Token amount"
              value={grantForm?.tokens ?? 0}
              onChange={(event) =>
                setGrantForm((current) =>
                  current
                    ? {
                        ...current,
                        tokens: Number(event.target.value || 0),
                      }
                    : current,
                )
              }
              inputProps={{ min: 1, max: 10000, step: 1 }}
              error={grantTokensInvalid}
              helperText={grantTokensInvalid ? 'Enter an integer between 1 and 10,000.' : ''}
              fullWidth
            />
            <TextField
              label="Reason (optional)"
              value={grantForm?.reason ?? ''}
              onChange={(event) =>
                setGrantForm((current) =>
                  current
                    ? {
                        ...current,
                        reason: event.target.value,
                      }
                    : current,
                )
              }
              fullWidth
            />
            {grantTokensMutation.isError ? (
              <Typography variant="body2" color="error">
                {(grantTokensMutation.error as Error).message}
              </Typography>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              grantTokensMutation.reset();
              setGrantForm(null);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              if (grantForm && !grantTokensInvalid) {
                grantTokensMutation.mutate(grantForm);
              }
            }}
            disabled={grantTokensMutation.isPending || !grantForm || grantTokensInvalid}
          >
            Grant tokens
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!pendingReset} onClose={() => setPendingReset(null)}>
        <DialogTitle>Reset study progress</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This deletes the user&apos;s stored study progress and review history. Account access remains intact.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingReset(null)}>Cancel</Button>
          <Button
            color="warning"
            variant="contained"
            onClick={() => {
              if (pendingReset) resetMutation.mutate(pendingReset);
              setPendingReset(null);
            }}
            disabled={resetMutation.isPending}
          >
            Reset progress
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!pendingDelete} onClose={() => setPendingDelete(null)}>
        <DialogTitle>Delete user</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete this user? This also removes sessions, refresh tokens, and study progress.
          </DialogContentText>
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

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <Card variant="outlined" sx={{ flex: 1, minWidth: 0 }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h5">{value.toLocaleString()}</Typography>
      </CardContent>
    </Card>
  );
}

function formatUserName(user: UserItem) {
  return (
    user.name ||
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
    'Unnamed user'
  );
}

function formatAuthMethod(authMethod: UserItem['authMethod']) {
  switch (authMethod) {
    case 'PASSWORD':
      return 'Password';
    case 'GOOGLE':
      return 'Google';
    case 'HYBRID':
      return 'Hybrid';
    default:
      return 'Unknown';
  }
}

function formatDateTime(value?: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getPasswordValidationMessage(form: EditUserForm | null) {
  if (!form) return null;
  const hasPasswordInput = Boolean(form.password.length || form.confirmPassword.length);
  if (!hasPasswordInput) return null;
  if (form.password.length < 8) return 'New password must be at least 8 characters.';
  if (form.password !== form.confirmPassword) return 'New password and confirmation must match.';
  return null;
}

function getNameValidationMessage(form: EditUserForm | null) {
  if (!form) return null;
  if (!normalizeEditableName(form.firstName)) return 'First name cannot be empty.';
  if (!normalizeEditableName(form.lastName)) return 'Last name cannot be empty.';
  return null;
}

function hasEditFormChanges(form: EditUserForm | null) {
  if (!form) return false;
  return (
    normalizeEditableName(form.firstName) !== normalizeEditableName(form.initialFirstName) ||
    normalizeEditableName(form.lastName) !== normalizeEditableName(form.initialLastName) ||
    form.role !== form.initialRole ||
    Boolean(form.password)
  );
}

function normalizeEditableName(value: string) {
  const normalized = value.trim();
  return normalized || null;
}
