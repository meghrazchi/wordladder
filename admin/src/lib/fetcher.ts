const API = import.meta.env.VITE_API_BASE ?? '/api';
const API_KEY_ENV = import.meta.env.VITE_API_KEY ?? '';

export async function api<T>(path: string, init: RequestInit = {}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_access') : null;
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const apiKey = typeof window !== 'undefined' ? localStorage.getItem('admin_api_key') || API_KEY_ENV : API_KEY_ENV;
  if (apiKey) headers.set('x-api-key', apiKey);
  const res = await fetch(`${API}${path}`, { ...init, headers });
  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('admin_access');
      window.dispatchEvent(new Event('admin:unauthorized'));
    }
    throw new Error('Unauthorized');
  }
  if (res.status === 403) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('admin_access');
      window.dispatchEvent(
        new CustomEvent('admin:access-denied', {
          detail: { message: 'Admin access is required to use the dashboard.' },
        }),
      );
    }
    throw new Error('Admin access is required to use the dashboard.');
  }
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<T>;
}
