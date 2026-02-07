import { useEffect, useMemo, useState, useCallback } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Container,
  Paper,
  Box,
  TextField,
  Button,
  Stack,
  Card,
  CardContent,
  CardActions,
  Chip,
  Divider,
  IconButton,
  Tooltip,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import LogoutIcon from '@mui/icons-material/Logout';
import SendIcon from '@mui/icons-material/Send';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

type Tokens = { accessToken: string; refreshToken: string };

const API = import.meta.env.VITE_API_BASE ?? '/api';
const API_KEY_ENV = import.meta.env.VITE_API_KEY ?? '';

async function api<T>(path: string, init: RequestInit = {}) {
  const token = localStorage.getItem('admin_access');
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const apiKey = localStorage.getItem('admin_api_key') || API_KEY_ENV;
  if (apiKey) headers.set('x-api-key', apiKey);
  const res = await fetch(`${API}${path}`, { ...init, headers });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<T>;
}

function useAuth() {
  const [tokens, setTokens] = useState<Tokens | null>(() => {
    const stored = localStorage.getItem('admin_tokens');
    return stored ? JSON.parse(stored) : null;
  });

  const set = useCallback((t: Tokens | null) => {
    setTokens(t);
    if (t) {
      localStorage.setItem('admin_tokens', JSON.stringify(t));
      localStorage.setItem('admin_access', t.accessToken);
    } else {
      localStorage.removeItem('admin_tokens');
      localStorage.removeItem('admin_access');
    }
  }, []);

  return { tokens, setTokens: set };
}

export default function App() {
  const qc = useQueryClient();
  const { tokens, setTokens } = useAuth();
  const [creds, setCreds] = useState({ email: '', password: '' });
  const [apiKey, setApiKey] = useState(API_KEY_ENV || '');

  const statsQuery = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<{ userCount: number; activeUsers: number; vocabCount: number; reviewCount: number }>('/admin/stats'),
    enabled: !!tokens,
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api<{ items: any[]; total: number }>('/admin/users?limit=25'),
    enabled: !!tokens,
  });

  const loginMutation = useMutation({
    mutationFn: async () => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers['x-api-key'] = apiKey;
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers,
        body: JSON.stringify(creds),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as Tokens;
      setTokens(data);
      if (apiKey) localStorage.setItem('admin_api_key', apiKey);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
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

  const vocabQuery = useQuery({
    queryKey: ['admin', 'vocab'],
    queryFn: () => api<{ items: any[]; total: number }>('/admin/vocabulary?limit=20'),
    enabled: !!tokens,
  });

  const loggedIn = useMemo(() => !!tokens, [tokens]);

  useEffect(() => {
    if (!tokens) {
      qc.removeQueries({ queryKey: ['admin'] });
    }
  }, [tokens, qc]);

  return (
    <>
      <AppBar position="static" color="primary">
        <Toolbar sx={{ gap: 2 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            Wort Ladder · Admin
          </Typography>
          {loggedIn && (
            <Button color="inherit" startIcon={<LogoutIcon />} onClick={() => setTokens(null)}>
              Sign out
            </Button>
          )}
        </Toolbar>
      </AppBar>

      <Container sx={{ py: 4 }}>
        {!loggedIn ? (
          <Paper sx={{ p: 3, maxWidth: 420, mx: 'auto' }}>
            <Typography variant="h6" gutterBottom>
              Admin sign in
            </Typography>
            <Stack spacing={2}>
              <TextField
                label="Email"
                type="email"
                value={creds.email}
                onChange={(e) => setCreds((s) => ({ ...s, email: e.target.value }))}
                autoComplete="username"
              />
              <TextField
                label="Password"
                type="password"
                value={creds.password}
                onChange={(e) => setCreds((s) => ({ ...s, password: e.target.value }))}
                autoComplete="current-password"
              />
              <Button
                variant="contained"
                onClick={() => loginMutation.mutate()}
                disabled={loginMutation.isPending}
              >
                Sign in
              </Button>
              {loginMutation.isError && (
                <Typography color="error" variant="body2">
                  {(loginMutation.error as Error).message}
                </Typography>
              )}
            </Stack>
          </Paper>
        ) : (
          <Stack spacing={3}>
            <Box
              sx={{
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              }}
            >
              {[
                { title: 'Users', value: statsQuery.data?.userCount ?? 0 },
                { title: 'Active users', value: statsQuery.data?.activeUsers ?? 0 },
                { title: 'Vocab items', value: statsQuery.data?.vocabCount ?? 0 },
                { title: 'Reviews', value: statsQuery.data?.reviewCount ?? 0 },
              ].map((card) => (
                <Card key={card.title}>
                  <CardContent>
                    <Typography variant="overline">{card.title}</Typography>
                    <Typography variant="h4">{card.value}</Typography>
                  </CardContent>
                </Card>
              ))}
            </Box>

            <Paper sx={{ p: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
                <Typography variant="h6">Users</Typography>
                <IconButton size="small" onClick={() => qc.invalidateQueries({ queryKey: ['admin', 'users'] })}>
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Stack>
              <Divider />
              <Stack spacing={1} mt={2}>
                {usersQuery.data?.items.map((u) => (
                  <Card key={u.id} variant="outlined">
                    <CardContent>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <div>
                          <Typography variant="subtitle1">{u.firstName || u.lastName ? `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() : u.email}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {u.email}
                          </Typography>
                          <Stack direction="row" gap={1} mt={1}>
                            <Chip size="small" label={u.role} color={u.role === 'ADMIN' ? 'secondary' : 'default'} />
                            <Chip size="small" label={u.status} color={u.status === 'ACTIVE' ? 'success' : u.status === 'PENDING_VERIFICATION' ? 'warning' : 'default'} />
                          </Stack>
                        </div>
                        <Stack direction="row" gap={1}>
                          <Tooltip title="Activate">
                            <span>
                              <IconButton
                                onClick={() => statusMutation.mutate({ id: u.id, status: 'ACTIVE' })}
                                disabled={statusMutation.isPending}
                              >
                                <CheckCircleIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Disable">
                            <span>
                              <IconButton
                                onClick={() => statusMutation.mutate({ id: u.id, status: 'DISABLED' })}
                                disabled={statusMutation.isPending}
                              >
                                <BlockIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Resend verification">
                            <span>
                              <IconButton
                                onClick={() => resendMutation.mutate(u.id)}
                                disabled={resendMutation.isPending}
                              >
                                <SendIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Stack>
                      </Stack>
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            </Paper>

            <Paper sx={{ p: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
                <Typography variant="h6">Vocabulary (first 20)</Typography>
                <IconButton size="small" onClick={() => qc.invalidateQueries({ queryKey: ['admin', 'vocab'] })}>
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Stack>
              <Divider />
              <Box
                sx={{
                  display: 'grid',
                  gap: 1,
                  mt: 1,
                  gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
                }}
              >
                {vocabQuery.data?.items.map((v) => (
                  <Card key={v.id} variant="outlined">
                    <CardContent>
                      <Typography variant="subtitle1">{v.word}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {v.languageCode} · rank {v.rank} · level {v.level}
                      </Typography>
                    </CardContent>
                    <CardActions>
                      <Button size="small" disabled>
                        Edit (coming soon)
                      </Button>
                    </CardActions>
                  </Card>
                ))}
              </Box>
            </Paper>
          </Stack>
        )}
      </Container>
    </>
  );
}
