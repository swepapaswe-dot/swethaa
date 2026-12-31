/* ==========================================================================
   CorpFlow REST API Client (fetch + httpOnly cookie auth)
   ========================================================================== */

window.CF = window.CF || {};

(function (CF) {
  function buildQuery(params) {
    if (!params) return '';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        qs.set(key, String(val).trim());
      }
    });
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  async function request(method, path, body = null, params = null) {
    const url = `${path}${buildQuery(params)}`;
    const options = {
      method,
      credentials: 'include',
      headers: {}
    };

    if (body !== null && method !== 'GET') {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 && !path.includes('/api/auth/login')) {
      window.location.replace('/login');
      throw new Error(data.message || 'Session expired. Redirecting to login.');
    }

    if (!res.ok || data.success === false) {
      throw new Error(data.message || `Request failed (${res.status})`);
    }

    return data;
  }

  CF.api = {
    get: (path, params) => request('GET', path, null, params),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body),
    patch: (path, body) => request('PATCH', path, body),
    del: (path) => request('DELETE', path)
  };
})(window.CF);
