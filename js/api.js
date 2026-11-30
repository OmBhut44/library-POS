/* Minimal API boundary for the static UI. Keep tokens out of localStorage. */
const LibraryApi = (() => {
  const accessKey = 'library_pos_access_token';
  const refreshKey = 'library_pos_refresh_token';
  const defaultBaseUrl = location.port === '8000' ? '/api/v1' : 'http://127.0.0.1:8000/api/v1';
  const baseUrl = (window.LIBRARY_POS_API_BASE_URL || defaultBaseUrl).replace(/\/$/, '');

  const tokens = () => ({ access: sessionStorage.getItem(accessKey), refresh: localStorage.getItem(refreshKey) || sessionStorage.getItem(refreshKey) });
  const clearSession = () => { sessionStorage.removeItem(accessKey); sessionStorage.removeItem(refreshKey); localStorage.removeItem(refreshKey); };

  async function request(path, options = {}, retry = true) {
    const current = tokens();
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');
    if (options.body) headers.set('Content-Type', 'application/json');
    if (current.access) headers.set('Authorization', `Bearer ${current.access}`);
    const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
    if (response.status === 401 && retry && current.refresh) {
      const refreshed = await refresh();
      if (refreshed) return request(path, options, false);
    }
    if (response.status === 204) return null;
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.detail || 'The server could not complete this request.');
    return payload;
  }

  async function refresh() {
    const { refresh: refreshToken } = tokens();
    if (!refreshToken) return false;
    try {
      const response = await fetch(`${baseUrl}/auth/login/refresh/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: refreshToken }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error();
      sessionStorage.setItem(accessKey, payload.access);
      if (payload.refresh) localStorage.setItem(refreshKey, payload.refresh);
      return true;
    } catch (_) { clearSession(); return false; }
  }

  return {
    isAuthenticated: () => Boolean(tokens().access || tokens().refresh),
    async login(email, password, remember) {
      const payload = await request('/auth/login/', { method: 'POST', body: JSON.stringify({ email, password }) }, false);
      sessionStorage.setItem(accessKey, payload.access);
      if (remember) localStorage.setItem(refreshKey, payload.refresh);
      else sessionStorage.setItem(refreshKey, payload.refresh);
      return request('/auth/me/');
    },
    async logout() {
      const { refresh: refreshToken } = tokens();
      try { if (refreshToken) await request('/auth/logout/', { method: 'POST', body: JSON.stringify({ refresh: refreshToken }) }, false); }
      finally { clearSession(); sessionStorage.removeItem(refreshKey); }
    },
    dashboard: () => request('/dashboard/'),
    books: (params = '') => request(`/books/${params}`),
    loans: (params = '') => request(`/loans/${params}`),
    users: (params = '') => request(`/users/${params}`),
  };
})();
