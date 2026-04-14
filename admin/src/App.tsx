import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Box, Button, Container, Paper, Stack, TextField, Typography } from '@mui/material';
import { loadView, saveView, loadToken, saveToken } from './lib/storage';
import { routes, ViewKey } from './app/routes';
import VocabPage from './features/vocab/VocabPage';
import VocabSetsPage from './features/vocab/VocabSetsPage';
import { PageShell } from './components/layout/PageShell';

const API = import.meta.env.VITE_API_BASE ?? '/api';
const API_KEY_ENV = import.meta.env.VITE_API_KEY ?? '';

type Tokens = { accessToken: string; refreshToken?: string };
type DecodedAccessToken = { role?: string };

const NON_ADMIN_MESSAGE = 'This account does not have admin access.'

function decodeAccessToken(accessToken: string): DecodedAccessToken | null {
  try {
    const [, rawPayload] = accessToken.split('.');
    if (!rawPayload) return null;
    const normalized = rawPayload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    return JSON.parse(window.atob(padded)) as DecodedAccessToken;
  } catch {
    return null;
  }
}

function isAdminAccessToken(accessToken?: string | null) {
  if (!accessToken) return false;
  return decodeAccessToken(accessToken)?.role === 'ADMIN';
}

export default function App() {
  const qc = useQueryClient();
  const [creds, setCreds] = useState({ email: '', password: '' });
  const [apiKey, setApiKey] = useState(API_KEY_ENV || '');
  const [token, setToken] = useState<string | null>(() => {
    const stored = loadToken();
    return isAdminAccessToken(stored) ? stored : null;
  });
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [view, setView] = useState<ViewKey>(() => {
    const saved = loadView() as ViewKey | null;
    return saved &&
      ['stats', 'users', 'moderation', 'vocab', 'vocabEdit', 'vocabAdd', 'vocabSets', 'vocabSetEdit', 'settings', 'quizStats'].includes(saved)
      ? saved
      : 'stats';
  });

  useEffect(() => {
    saveView(view);
  }, [view]);

  useEffect(() => {
    if (!token) qc.removeQueries({ queryKey: ['admin'] });
  }, [token, qc]);

  useEffect(() => {
    const stored = loadToken();
    if (!stored || isAdminAccessToken(stored)) return;
    saveToken(null);
    localStorage.removeItem('admin_api_key');
    setAuthMessage(NON_ADMIN_MESSAGE);
  }, []);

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
      if (!isAdminAccessToken(data.accessToken)) {
        throw new Error(NON_ADMIN_MESSAGE);
      }
      setAuthMessage(null);
      saveToken(data.accessToken);
      setToken(data.accessToken);
      if (apiKey) localStorage.setItem('admin_api_key', apiKey);
    },
  });

  const handleLogout = (message?: string) => {
    saveToken(null);
    localStorage.removeItem('admin_api_key');
    setToken(null);
    qc.clear();
    if (message) setAuthMessage(message);
  };

  useEffect(() => {
    const unauthorizedHandler = () => handleLogout();
    const accessDeniedHandler = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      handleLogout(detail?.message ?? NON_ADMIN_MESSAGE);
    };
    window.addEventListener('admin:unauthorized', unauthorizedHandler);
    window.addEventListener('admin:access-denied', accessDeniedHandler as EventListener);
    return () => {
      window.removeEventListener('admin:unauthorized', unauthorizedHandler);
      window.removeEventListener('admin:access-denied', accessDeniedHandler as EventListener);
    };
  }, []);

  const current = routes[view]?.component ?? routes.stats.component;

  return (
    <>
      {!token ? (
        <Container maxWidth="sm" sx={{ py: 6 }}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Admin sign in
            </Typography>
            <Stack spacing={2}>
              {!API_KEY_ENV && (
                <TextField
                  label="API key"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  helperText="Required if backend API_KEY is set"
                />
              )}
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
              <Button variant="contained" onClick={() => loginMutation.mutate()} disabled={loginMutation.isPending}>
                Sign in
              </Button>
              {authMessage && (
                <Typography color="error" variant="body2">
                  {authMessage}
                </Typography>
              )}
              {loginMutation.isError && (
                <Typography color="error" variant="body2">
                  {(loginMutation.error as Error).message}
                </Typography>
              )}
            </Stack>
          </Paper>
        </Container>
      ) : (
        <PageShell view={view} setView={setView} loggedIn={!!token} onLogout={handleLogout}>
          <Box>
            {view === 'vocab' ? (
              <VocabPage
                onAdd={() => {
                  localStorage.removeItem('admin_vocab_edit_id');
                  (window as any)._adminVocabBack = () => setView('vocab');
                  setView('vocabAdd');
                }}
                onEdit={(id) => {
                  localStorage.setItem('admin_vocab_edit_id', id);
                  (window as any)._adminVocabBack = () => setView('vocab');
                  setView('vocabEdit');
                }}
                onModerate={() => setView('moderation')}
                onManageSets={() => setView('vocabSets')}
              />
            ) : view === 'vocabEdit' ? (
              routes.vocabEdit.component
            ) : view === 'vocabAdd' ? (
              routes.vocabAdd.component
            ) : view === 'vocabSets' ? (
              <VocabSetsPage
                onAdd={() => {
                  localStorage.removeItem('admin_vocab_set_id');
                  (window as any)._adminVocabSetBack = () => setView('vocabSets');
                  setView('vocabSetEdit');
                }}
                onEdit={(id) => {
                  localStorage.setItem('admin_vocab_set_id', id);
                  (window as any)._adminVocabSetBack = () => setView('vocabSets');
                  setView('vocabSetEdit');
                }}
                onBack={() => setView('vocab')}
              />
            ) : view === 'vocabSetEdit' ? (
              routes.vocabSetEdit.component
            ) : (
              current
            )}
          </Box>
        </PageShell>
      )}
    </>
  );
}
