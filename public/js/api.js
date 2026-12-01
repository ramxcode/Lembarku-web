// public/js/api.js
// Wrapper fetch ke /api/* – selalu menyertakan cookie (credentials: "include")
// Sesi dikelola via cookie httpOnly, bukan penyimpanan browser

const API = (() => {
  const BASE = '/api';

  // ============================================================
  // Helper fetch dasar
  // ============================================================
  async function request(method, path, body = null, isFormData = false) {
    const opts = {
      method,
      credentials: 'include', // kirim cookie httpOnly
      headers: {},
    };

    if (body && !isFormData) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    } else if (isFormData) {
      // Untuk FormData (upload avatar), biarkan browser set Content-Type
      opts.body = body;
    }

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const err = new Error(data.error || `Kesalahan server (${res.status})`);
      err.status = res.status;
      throw err;
    }

    return data;
  }

  // ============================================================
  // Auth
  // ============================================================
  const auth = {
    register: (payload) => request('POST', '/auth/register', payload),
    login:    (payload) => request('POST', '/auth/login',    payload),
    logout:   ()        => request('POST', '/auth/logout'),
    me:       ()        => request('GET',  '/auth/me'),
  };

  // ============================================================
  // Buku
  // ============================================================
  const books = {
    list:    (status)   => request('GET',   `/books${status ? `?status=${status}` : ''}`),
    add:     (payload)  => request('POST',  '/books', payload),
    search:  (q)        => request('GET',   `/books/search?q=${encodeURIComponent(q)}`),
    progress:(id, page) => request('PATCH', `/books/${id}/progress`, { current_page: page }),
    finish:  (id, data) => request('POST',  `/books/${id}/finish`, data),
    remove:  (id)       => request('DELETE', `/books/${id}`),
  };

  // ============================================================
  // Profil
  // ============================================================
  const profile = {
    me:          ()           => request('GET',   '/profile/me'),
    update:      (payload)    => request('PATCH', '/profile/me', payload),
    uploadAvatar:(formData)   => request('POST',  '/profile/avatar', formData, true),
    public:      (username)   => request('GET',   `/profile/${username}`),
  };

  // ============================================================
  // Statistik & badge
  // ============================================================
  const stats = {
    get:    () => request('GET', '/stats'),
    badges: () => request('GET', '/stats/badges'),
  };

  // ============================================================
  // Admin
  // ============================================================
  const admin = {
    stats:      ()   => request('GET',    '/admin/stats'),
    users:      ()   => request('GET',    '/admin/users'),
    userDetail: (id) => request('GET',    `/admin/users/${id}`),
    deleteUser: (id) => request('DELETE', `/admin/users/${id}`),
  };

  return { auth, books, profile, stats, admin };
})();
