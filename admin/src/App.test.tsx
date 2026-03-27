import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';

describe('Admin App smoke test', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders sign in heading when logged out', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <App />
      </QueryClientProvider>,
    );
    expect(screen.getByText(/Admin sign in/i)).toBeInTheDocument();
  });

  it('rejects non-admin users after login', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accessToken: makeAccessToken('USER') }),
      text: async () => '',
    });
    vi.stubGlobal('fetch', fetchMock);

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <App />
      </QueryClientProvider>,
    );

    await user.type(screen.getByLabelText(/Email/i), 'user@test.com');
    await user.type(screen.getByLabelText(/Password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(await screen.findByText(/does not have admin access/i)).toBeInTheDocument();
    expect(localStorage.getItem('admin_access')).toBeNull();
    expect(screen.getByText(/Admin sign in/i)).toBeInTheDocument();
  });
});

function makeAccessToken(role: string) {
  const encode = (value: Record<string, string>) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role })}.signature`;
}
