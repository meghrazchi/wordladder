export function loadView(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('admin_view');
}

export function saveView(view: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('admin_view', view);
}

export function loadToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('admin_access');
}

export function saveToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) localStorage.setItem('admin_access', token);
  else localStorage.removeItem('admin_access');
}
