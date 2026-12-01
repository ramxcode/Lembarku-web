// public/js/app.js
// Routing SPA antar section, render UI, event handlers
// Semua state dari server via cookie sesi, tidak ada penyimpanan browser

// ============================================================
// State global (hanya di memori, direset saat refresh)
// ============================================================
let currentUser  = null;  // data user yang sedang login
let currentStats = null;  // statistik terakhir
let currentRakStatus = 'want'; // tab rak aktif
let busyFetch    = false; // flag mencegah double submit

// ============================================================
// Routing: navigasi berbasis History API (/section, /u/username)
// ============================================================
const VALID_SECTIONS = ['beranda', 'cari', 'rak', 'profil', 'pencapaian', 'admin', 'login'];

function navigate(sectionName, skipHistory = false) {
  if (!VALID_SECTIONS.includes(sectionName)) {
    sectionName = currentUser ? 'beranda' : 'login';
  }

  // Sembunyikan semua section
  document.querySelectorAll('.section').forEach(s => s.classList.add('hidden'));

  const target = document.getElementById(`section-${sectionName}`);
  if (target) {
    target.classList.remove('hidden');
    // Fokus ke konten utama (aksesibilitas navigasi keyboard)
    document.getElementById('main-content').focus?.();
  }

  // Update nav aktif
  document.querySelectorAll('.nav-link, .mobile-nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset.section === sectionName);
  });

  const targetPath = `/${sectionName}`;
  if (!skipHistory) {
    if (window.location.pathname !== targetPath || window.location.hash) {
      history.pushState({ section: sectionName }, '', targetPath);
    }
  } else if (window.location.pathname !== targetPath || window.location.hash) {
    history.replaceState({ section: sectionName }, '', targetPath);
  }

  // Muat data sesuai section
  if (sectionName === 'beranda')     loadBeranda();
  if (sectionName === 'rak')         loadRak(currentRakStatus);
  if (sectionName === 'profil')      loadProfil();
  if (sectionName === 'pencapaian')  loadPencapaian();
  if (sectionName === 'admin')       loadAdmin();
  if (sectionName === 'login')       { /* tidak perlu load data */ }
  if (sectionName === 'cari')        { /* idle state sudah ditampilkan */ }
}

// Tangani route profil publik /u/{username}
function routePublicProfile(username, skipHistory = false) {
  document.querySelectorAll('.section').forEach(s => s.classList.add('hidden'));
  document.getElementById('section-publik').classList.remove('hidden');

  document.querySelectorAll('.nav-link, .mobile-nav-link').forEach(link => {
    link.classList.remove('active');
  });

  const targetPath = `/u/${encodeURIComponent(username)}`;
  if (!skipHistory) {
    history.pushState({ publicUser: username }, '', targetPath);
  } else if (window.location.pathname !== targetPath || window.location.hash) {
    history.replaceState({ publicUser: username }, '', targetPath);
  }

  loadPublicProfile(username);
}

// Tentukan halaman dari pathname (atau fallback hash lama)
function resolveRoute() {
  const rawHash = window.location.hash.replace(/^#/, '');
  const rawPath = window.location.pathname;
  const route   = rawHash ? (rawHash.startsWith('/') ? rawHash : `/${rawHash}`) : rawPath;
  const clean   = route.replace(/\/+$/, '') || '/';

  if (clean.startsWith('/u/')) {
    const username = decodeURIComponent(clean.slice(3).split('/')[0] || '');
    if (username) {
      routePublicProfile(username, true);
      return;
    }
  }

  const section = clean.replace(/^\/+/, '');
  if (section && VALID_SECTIONS.includes(section)) {
    if (!currentUser && section !== 'login') {
      navigate('login', true);
    } else {
      navigate(section, true);
    }
  } else {
    navigate(currentUser ? 'beranda' : 'login', true);
  }
}

// ============================================================
// Init: periksa sesi, lalu tentukan halaman awal
// ============================================================
async function init() {
  // Periksa apakah ada sesi login via cookie
  try {
    const { user } = await API.auth.me();
    currentUser = user;
    setLoggedInUI(true);
  } catch {
    currentUser = null;
    setLoggedInUI(false);
  }

  // Routing awal dari URL pathname
  resolveRoute();

  // Sembunyikan page loader
  const loader = document.getElementById('page-loader');
  loader.classList.add('fade-out');
  setTimeout(() => loader.remove(), 400);
}

// ============================================================
// Set tampilan UI berdasarkan status login
// ============================================================
function setLoggedInUI(isLoggedIn) {
  const btnLogout       = document.getElementById('btn-logout');
  const btnLogoutMobile = document.getElementById('btn-logout-mobile');
  const btnLoginNav     = document.getElementById('btn-login-nav');
  const btnLoginMobile  = document.getElementById('btn-login-mobile');
  const navAdminLink    = document.getElementById('nav-admin-link');

  if (isLoggedIn) {
    btnLogout?.classList.remove('hidden');
    btnLogoutMobile?.classList.remove('hidden');
    btnLoginNav?.classList.add('hidden');
    btnLoginMobile?.classList.add('hidden');
    // Tampilkan link admin jika email cocok dengan admin
    checkAndShowAdminNav();
  } else {
    btnLogout?.classList.add('hidden');
    btnLogoutMobile?.classList.add('hidden');
    btnLoginNav?.classList.remove('hidden');
    btnLoginMobile?.classList.remove('hidden');
    navAdminLink?.classList.add('hidden');
  }
}

// Cek apakah user adalah admin dengan mencoba hit endpoint admin
async function checkAndShowAdminNav() {
  try {
    await API.admin.stats(); // hanya berhasil jika admin
    document.getElementById('nav-admin-link')?.classList.remove('hidden');
    document.getElementById('nav-admin-mobile-link')?.classList.remove('hidden');
  } catch {
    document.getElementById('nav-admin-link')?.classList.add('hidden');
    document.getElementById('nav-admin-mobile-link')?.classList.add('hidden');
  }
}

// ============================================================
// Guard: cek login sebelum akses section privat
// ============================================================
function requireLogin(sectionName) {
  if (!currentUser) {
    UI.toast('Silakan masuk terlebih dahulu.', 'info');
    navigate('login');
    return false;
  }
  return true;
}

// ============================================================
// BERANDA
// ============================================================
async function loadBeranda() {
  if (!requireLogin('beranda')) return;

  try {
    const [statsRes, badgesRes, booksRes] = await Promise.all([
      API.stats.get(),
      API.stats.badges(),
      API.books.list('reading'),
    ]);

    currentStats = statsRes;
    renderBerandaStats(statsRes);
    renderBerandaBadges(badgesRes.badges);
    renderCurrentlyReading(booksRes.books);
  } catch (err) {
    UI.toast('Gagal memuat data beranda.', 'error');
  }

  // Update greeting
  if (currentUser) {
    document.getElementById('greeting-name').textContent =
      currentUser.name || currentUser.username;
  }
}

function renderBerandaStats(stats) {
  document.getElementById('stat-total-buku').textContent = UI.formatNumber(stats.totalBooks);
  document.getElementById('stat-selesai').textContent    = UI.formatNumber(stats.totalDone);
  document.getElementById('stat-halaman').textContent    = UI.formatNumber(stats.totalPages);
  document.getElementById('stat-streak').textContent     = stats.streak || 0;

  document.getElementById('beranda-level-badge').textContent = `Level ${stats.level}`;
  document.getElementById('beranda-level-title').textContent = stats.levelTitle || 'Pembaca Pemula';

  // XP bar
  const xpCurrent = stats.xp || 0;
  const xpNext    = stats.nextLevelXp || 100;
  const xpBase    = stats.currentLevelXp || 0;
  const pct       = xpNext > xpBase
    ? Math.min(100, Math.round(((xpCurrent - xpBase) / (xpNext - xpBase)) * 100))
    : 100;

  UI.animateBar(document.getElementById('xp-bar'), pct);
  document.getElementById('xp-current').textContent = UI.formatNumber(xpCurrent);
  document.getElementById('xp-next').textContent    = UI.formatNumber(xpNext);

  const xpWrap = document.getElementById('xp-bar-wrap');
  xpWrap.setAttribute('aria-valuenow', pct);

  // Target bulanan
  const done = stats.doneThisMonth || 0;
  const goal = stats.monthlyGoal   || 3;
  const targetPct = Math.min(100, Math.round((done / goal) * 100));

  document.getElementById('target-done').textContent = done;
  document.getElementById('target-goal').textContent = goal;
  UI.animateBar(document.getElementById('target-bar'), targetPct);

  const targetWrap = document.getElementById('target-bar-wrap');
  targetWrap.setAttribute('aria-valuenow', targetPct);
}

function renderBerandaBadges(badges) {
  const list    = document.getElementById('recent-badges-list');
  const emptyEl = document.getElementById('recent-badges-empty');

  const earned = badges.filter(b => b.earned).slice(0, 5);

  if (earned.length === 0) {
    list.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  list.innerHTML = earned.map(b => `
    <div class="badge-chip" title="${escHtml(b.description)}">
      <span class="badge-icon" aria-hidden="true">${renderBadgeIcon(b.icon)}</span>
      <span>${escHtml(b.name)}</span>
    </div>
  `).join('');
}

function renderCurrentlyReading(books) {
  const list    = document.getElementById('currently-reading-list');
  const emptyEl = document.getElementById('currently-reading-empty');

  if (!books || books.length === 0) {
    list.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  list.innerHTML = books.slice(0, 5).map(book => {
    const pct = book.pages > 0 ? Math.round((book.current_page / book.pages) * 100) : 0;
    const coverEl = book.cover_url
      ? `<img src="${book.cover_url}" alt="Cover ${book.title}" class="book-compact-cover" width="40" height="60" loading="lazy">`
      : `<div class="book-compact-cover" style="display:flex;align-items:center;justify-content:center;font-size:1.1rem;color:var(--text-light);" aria-hidden="true"><i class="fa-solid fa-book-open"></i></div>`;

    return `
      <div class="book-compact-card">
        ${coverEl}
        <div class="book-compact-info">
          <div class="book-compact-title">${escHtml(book.title)}</div>
          <div class="book-compact-author">${escHtml(book.author)}</div>
          <div class="book-compact-progress">
            <div class="mini-progress-bar">
              <div class="mini-progress-fill" style="width:${pct}%"></div>
            </div>
            <div class="mini-progress-label">${book.current_page || 0} / ${book.pages || '?'} halaman</div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ============================================================
// RAK BUKU
// ============================================================
async function loadRak(status = 'want') {
  if (!requireLogin('rak')) return;

  currentRakStatus = status;

  // Update tab aktif
  document.querySelectorAll('.tab-btn').forEach(btn => {
    const isActive = btn.dataset.status === status;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive);
  });

  const listEl  = document.getElementById('rak-list');
  const loadEl  = document.getElementById('rak-loading');
  const errEl   = document.getElementById('rak-error');
  const emptyEl = document.getElementById('rak-empty');

  listEl.innerHTML  = '';
  loadEl.classList.remove('hidden');
  errEl.classList.add('hidden');
  emptyEl.classList.add('hidden');

  try {
    const { books } = await API.books.list(status);

    // Update badge jumlah di tab (ambil semua untuk count)
    API.books.list().then(({ books: all }) => {
      document.getElementById('count-want').textContent    = all.filter(b => b.status === 'want').length;
      document.getElementById('count-reading').textContent = all.filter(b => b.status === 'reading').length;
      document.getElementById('count-done').textContent    = all.filter(b => b.status === 'done').length;
    }).catch(() => {});

    loadEl.classList.add('hidden');

    if (!books || books.length === 0) {
      const msgMap = {
        want:    'Daftar buku yang ingin dibaca kosong.',
        reading: 'Belum ada buku yang sedang dibaca.',
        done:    'Belum ada buku yang diselesaikan.',
      };
      document.getElementById('rak-empty-msg').textContent = msgMap[status] || 'Rak ini kosong.';
      emptyEl.classList.remove('hidden');
      return;
    }

    listEl.innerHTML = books.map(book => renderBookCard(book, status)).join('');
    attachBookCardEvents(listEl, status);

  } catch (err) {
    loadEl.classList.add('hidden');
    document.getElementById('rak-error-msg').textContent =
      err.message || 'Gagal memuat rak buku.';
    errEl.classList.remove('hidden');
  }
}

function renderBookCard(book, status) {
  const coverEl = book.cover_url
    ? `<img src="${book.cover_url}" alt="Cover ${escHtml(book.title)}" class="book-card-cover" width="200" height="300" loading="lazy">`
    : `<div class="book-card-cover-placeholder" aria-hidden="true"><i class="fa-solid fa-book-open"></i></div>`;

  const pct = book.pages > 0
    ? Math.round((book.current_page / book.pages) * 100)
    : 0;

  const progressSection = status === 'reading' ? `
    <div class="card-progress">
      <div class="card-progress-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progres membaca ${escHtml(book.title)}">
        <div class="card-progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="card-progress-label">${book.current_page || 0} / ${book.pages || '?'} halaman</div>
      <div class="card-progress-input">
        <input
          type="number"
          class="input-halaman"
          value="${book.current_page || 0}"
          min="0"
          max="${book.pages || 9999}"
          aria-label="Halaman saat ini untuk ${escHtml(book.title)}"
        >
        <button class="btn-update-page" data-id="${book.id}" aria-label="Simpan progres ${escHtml(book.title)}">
          Simpan
        </button>
      </div>
    </div>
  ` : '';

  const actionsSection = status !== 'done' ? `
    <div class="book-card-actions">
      ${status === 'reading' ? `
        <button class="btn-selesai" data-id="${book.id}" data-title="${escHtml(book.title)}" aria-label="Tandai ${escHtml(book.title)} selesai">
          Tandai Selesai
        </button>
      ` : ''}
      <button class="btn-hapus-buku" data-id="${book.id}" aria-label="Hapus buku ${escHtml(book.title)}" title="Hapus buku">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    </div>
  ` : `
    <div class="book-card-actions">
      <div style="font-size:0.8rem;color:var(--gold);padding:var(--space-1) var(--space-2);">
        ${'★'.repeat(book.rating || 0)}${'☆'.repeat(5 - (book.rating || 0))}
      </div>
      <button class="btn-hapus-buku" data-id="${book.id}" aria-label="Hapus buku ${escHtml(book.title)}" title="Hapus buku">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    </div>
  `;

  return `
    <div class="book-card" role="listitem" data-book-id="${book.id}">
      ${coverEl}
      <div class="book-card-body">
        <div class="book-card-title">${escHtml(book.title)}</div>
        <div class="book-card-author">${escHtml(book.author)}</div>
        ${progressSection}
      </div>
      ${actionsSection}
    </div>
  `;
}

function attachBookCardEvents(container, status) {
  // Simpan progres halaman
  container.querySelectorAll('.btn-update-page').forEach(btn => {
    btn.addEventListener('click', async () => {
      const bookId = btn.dataset.id;
      const input  = btn.closest('.card-progress-input').querySelector('.input-halaman');
      const page   = parseInt(input.value);

      if (isNaN(page)) { UI.toast('Masukkan angka halaman yang valid.', 'error'); return; }

      try {
        UI.setButtonLoading(btn, true);
        await API.books.progress(bookId, page);
        UI.toast('Progres diperbarui.', 'success');
        loadRak(status);
      } catch (err) {
        UI.toast(err.message || 'Gagal menyimpan progres.', 'error');
        UI.setButtonLoading(btn, false);
      }
    });
  });

  // Tandai selesai
  container.querySelectorAll('.btn-selesai').forEach(btn => {
    btn.addEventListener('click', () => {
      openModalSelesai(btn.dataset.id, btn.dataset.title);
    });
  });

  // Hapus buku
  container.querySelectorAll('.btn-hapus-buku').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Yakin ingin menghapus buku ini dari rak?')) return;
      try {
        await API.books.remove(btn.dataset.id);
        UI.toast('Buku berhasil dihapus.', 'success');
        loadRak(currentRakStatus);
      } catch (err) {
        UI.toast(err.message || 'Gagal menghapus buku.', 'error');
      }
    });
  });
}

// ============================================================
// MODAL: Tandai Selesai
// ============================================================
let selectedRating = 0;

function openModalSelesai(bookId, bookTitle) {
  const modal = document.getElementById('modal-selesai');
  document.getElementById('selesai-book-id').value = bookId;
  document.getElementById('modal-book-title-display').textContent = bookTitle;
  document.getElementById('selesai-review').value  = '';
  document.getElementById('selesai-rating').value  = '';
  document.getElementById('selesai-tanggal').value = new Date().toISOString().split('T')[0];
  selectedRating = 0;
  resetStars();
  UI.openModal(modal);
}

function resetStars() {
  document.querySelectorAll('.star-btn').forEach(btn => {
    btn.classList.remove('active');
  });
}

function setStars(value) {
  document.querySelectorAll('.star-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.value) <= value);
  });
}

// ============================================================
// PROFIL
// ============================================================
async function loadProfil() {
  if (!requireLogin('profil')) return;

  try {
    const [profileRes, statsRes, badgesRes, booksRes] = await Promise.all([
      API.profile.me(),
      API.stats.get(),
      API.stats.badges(),
      API.books.list('done'),
    ]);

    const user  = profileRes.user;
    currentUser = user;

    // Header profil
    const avatarEl = document.getElementById('profil-avatar');
    avatarEl.src   = UI.avatarSrc(user.avatar_url, user.name);
    avatarEl.alt   = `Foto profil ${user.name}`;

    document.getElementById('profil-name').textContent     = user.name;
    document.getElementById('profil-username').textContent = `@${user.username}`;
    document.getElementById('profil-bio').textContent      = user.bio || '';

    // Statistik
    document.getElementById('profil-stat-buku').textContent   = UI.formatNumber(statsRes.totalDone);
    document.getElementById('profil-stat-halaman').textContent = UI.formatNumber(statsRes.totalPages);
    document.getElementById('profil-stat-level').textContent   = user.level;

    // Badge
    renderProfilBadges(badgesRes.badges, 'profil-badges');

    // Grid buku selesai
    renderCoverGrid(booksRes.books, 'profil-book-grid', 'profil-books-empty');

  } catch (err) {
    UI.toast('Gagal memuat profil.', 'error');
  }
}

function renderProfilBadges(badges, containerId) {
  const el = document.getElementById(containerId);
  el.innerHTML = badges.map(b => `
    <div class="badge-item ${b.earned ? 'earned' : ''}" title="${escHtml(b.description)}${b.earned && b.earned_at ? ', diraih ' + UI.formatDate(b.earned_at) : ''}">
      <div class="badge-icon-wrap">
        <span aria-hidden="true">${renderBadgeIcon(b.icon)}</span>
      </div>
      <div class="badge-name-label">${escHtml(b.name)}</div>
    </div>
  `).join('');
}

function renderCoverGrid(books, gridId, emptyId) {
  const grid  = document.getElementById(gridId);
  const empty = document.getElementById(emptyId);

  if (!books || books.length === 0) {
    grid.innerHTML = '';
    empty?.classList.remove('hidden');
    return;
  }

  empty?.classList.add('hidden');

  grid.innerHTML = books.map(book => {
    const coverEl = book.cover_url
      ? `<img src="${book.cover_url}" alt="Cover ${escHtml(book.title)}" class="cover-grid-img" loading="lazy">`
      : `<div class="cover-grid-placeholder" aria-hidden="true"><i class="fa-solid fa-book-open"></i></div>`;

    return `
      <button
        class="cover-grid-item"
        data-book='${JSON.stringify({
          title:      book.title,
          author:     book.author,
          cover_url:  book.cover_url || '',
          rating:     book.rating,
          review:     book.review,
          finished_at: book.finished_at,
        })}'
        aria-label="Lihat detail buku ${escHtml(book.title)}"
      >
        ${coverEl}
      </button>
    `;
  }).join('');

  // Event: klik cover buka modal detail
  grid.querySelectorAll('.cover-grid-item').forEach(btn => {
    btn.addEventListener('click', () => {
      let book;
      try { book = JSON.parse(btn.dataset.book); } catch { return; }
      openModalDetailBuku(book);
    });
  });
}

function openModalDetailBuku(book) {
  const modal    = document.getElementById('modal-detail-buku');
  const coverImg = document.getElementById('detail-cover');

  document.getElementById('modal-detail-title').textContent = book.title;
  document.getElementById('detail-author').textContent      = `oleh ${book.author}`;
  document.getElementById('detail-review').textContent      = book.review || '';
  document.getElementById('detail-tanggal').textContent     = book.finished_at
    ? `Selesai ${UI.formatDate(book.finished_at)}`
    : '';

  document.getElementById('detail-stars').textContent = UI.starsHTML(book.rating);
  document.getElementById('detail-stars').setAttribute('aria-label', `Rating: ${book.rating || 0} dari 5 bintang`);

  if (book.cover_url) {
    coverImg.src    = book.cover_url;
    coverImg.alt    = `Cover ${book.title}`;
    coverImg.hidden = false;
  } else {
    coverImg.hidden = true;
  }

  UI.openModal(modal);
}

// ============================================================
// PENCAPAIAN
// ============================================================
async function loadPencapaian() {
  if (!requireLogin('pencapaian')) return;

  try {
    const { badges } = await API.stats.badges();
    renderAllBadges(badges);
  } catch (err) {
    UI.toast('Gagal memuat pencapaian.', 'error');
  }
}

function renderAllBadges(badges) {
  const grid = document.getElementById('all-badges-grid');
  grid.innerHTML = badges.map(b => `
    <div class="badge-card ${b.earned ? 'earned' : ''}">
      <div class="badge-card-icon" aria-hidden="true">${renderBadgeIcon(b.icon)}</div>
      <div class="badge-card-name">${escHtml(b.name)}</div>
      <div class="badge-card-desc">${escHtml(b.description)}</div>
      ${b.earned && b.earned_at
        ? `<div class="badge-card-date">Diraih ${UI.formatDate(b.earned_at)}</div>`
        : ''}
    </div>
  `).join('');
}

// ============================================================
// PROFIL PUBLIK
// ============================================================
async function loadPublicProfile(username) {
  const loadEl   = document.getElementById('publik-loading');
  const errEl    = document.getElementById('publik-error');
  const contentEl = document.getElementById('publik-content');

  loadEl.classList.remove('hidden');
  errEl.classList.add('hidden');
  contentEl.classList.add('hidden');

  try {
    const { user, books, badges, stats } = await API.profile.public(username);

    loadEl.classList.add('hidden');
    contentEl.classList.remove('hidden');

    const avatarEl = document.getElementById('publik-avatar');
    avatarEl.src   = UI.avatarSrc(user.avatar_url, user.name);
    avatarEl.alt   = `Foto profil ${user.name}`;

    document.getElementById('publik-name').textContent     = user.name;
    document.getElementById('publik-username').textContent = `@${user.username}`;
    document.getElementById('publik-bio').textContent      = user.bio || '';

    document.getElementById('publik-stat-buku').textContent    = UI.formatNumber(stats.totalDone);
    document.getElementById('publik-stat-halaman').textContent  = UI.formatNumber(stats.totalPages);
    document.getElementById('publik-stat-level').textContent    = user.level;

    renderProfilBadges(badges.filter(b => b.earned), 'publik-badges');
    renderCoverGrid(books, 'publik-book-grid', 'publik-books-empty');

    // Tombol salin link
    document.getElementById('btn-salin-profil-publik').addEventListener('click', () => {
      copyProfilLink(username);
    });

    // Update title halaman
    document.title = `${user.name} (@${user.username}) – LembarKu`;

  } catch (err) {
    loadEl.classList.add('hidden');
    document.getElementById('publik-error-msg').textContent =
      err.status === 404 ? `Pengguna @${username} tidak ditemukan.` : 'Gagal memuat profil.';
    errEl.classList.remove('hidden');
  }
}

function copyProfilLink(username) {
  const link = `${window.location.origin}/u/${encodeURIComponent(username)}`;
  navigator.clipboard.writeText(link).then(() => {
    UI.toast('Link profil disalin!', 'success');
  }).catch(() => {
    UI.toast('Gagal menyalin link.', 'error');
  });
}

// ============================================================
// SEARCH BUKU
// ============================================================
let searchDebounceTimer = null;

function initSearch() {
  const input    = document.getElementById('search-input');
  const btnSearch = document.getElementById('btn-search');

  btnSearch.addEventListener('click', doSearch);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
  });

  // Retry
  document.getElementById('btn-search-retry')?.addEventListener('click', doSearch);
}

async function doSearch() {
  if (!requireLogin('cari')) return;

  const q = document.getElementById('search-input').value.trim();
  if (!q || q.length < 2) {
    UI.toast('Ketik minimal 2 karakter untuk mencari.', 'info');
    return;
  }

  const idleEl   = document.getElementById('search-idle');
  const loadEl   = document.getElementById('search-loading');
  const errEl    = document.getElementById('search-error');
  const listEl   = document.getElementById('search-list');

  idleEl.classList.add('hidden');
  errEl.classList.add('hidden');
  listEl.classList.add('hidden');
  loadEl.classList.remove('hidden');

  try {
    const { books } = await API.books.search(q);
    loadEl.classList.add('hidden');

    if (!books || books.length === 0) {
      idleEl.querySelector('p:last-child').textContent = `Tidak ada hasil untuk "${q}". Coba kata kunci lain atau tambah secara manual.`;
      idleEl.classList.remove('hidden');
      return;
    }

    listEl.innerHTML = books.map(book => renderSearchCard(book)).join('');
    listEl.classList.remove('hidden');

    // Event: tambah ke rak
    listEl.querySelectorAll('.btn-add-to-shelf').forEach(btn => {
      btn.addEventListener('click', async () => {
        const status = btn.dataset.status;
        const card   = btn.closest('.search-result-card');
        const payload = {
          title:     card.dataset.title,
          author:    card.dataset.author,
          cover_url: card.dataset.cover,
          pages:     parseInt(card.dataset.pages) || 0,
          genre:     card.dataset.genre || '',
          status,
        };

        try {
          UI.setButtonLoading(btn, true);
          await API.books.add(payload);
          btn.textContent = 'Ditambahkan';
          btn.classList.add('added');
          btn.disabled = true;
          UI.toast(`"${payload.title}" ditambahkan ke rak.`, 'success');
        } catch (err) {
          UI.toast(err.message || 'Gagal menambahkan buku.', 'error');
          UI.setButtonLoading(btn, false);
        }
      });
    });

  } catch (err) {
    loadEl.classList.add('hidden');
    document.getElementById('search-error-msg').textContent =
      err.message || 'Terjadi kesalahan saat mencari.';
    errEl.classList.remove('hidden');
  }
}

function renderSearchCard(book) {
  const coverEl = book.coverUrl
    ? `<img src="${book.coverUrl}" alt="Cover ${escHtml(book.title)}" class="search-cover" width="60" height="90" loading="lazy">`
    : `<div class="search-cover" style="display:flex;align-items:center;justify-content:center;font-size:1.6rem;color:var(--text-light);background:var(--bg-alt);" aria-hidden="true"><i class="fa-solid fa-book-open"></i></div>`;

  return `
    <div
      class="search-result-card"
      role="listitem"
      data-title="${escHtml(book.title)}"
      data-author="${escHtml(book.author)}"
      data-cover="${book.coverUrl || ''}"
      data-pages="${book.pages || 0}"
      data-genre="${escHtml(book.genre || '')}"
    >
      ${coverEl}
      <div class="search-info">
        <div class="search-title">${escHtml(book.title)}</div>
        <div class="search-author">${escHtml(book.author)}</div>
        <div class="search-meta">${book.year ? `${book.year}` : ''}${book.pages ? ` · ${UI.formatNumber(book.pages)} halaman` : ''}</div>
        <div class="search-actions">
          <button class="btn-add-to-shelf" data-status="want"    aria-label="Tambah ke daftar baca">Mau Dibaca</button>
          <button class="btn-add-to-shelf" data-status="reading" aria-label="Tambah ke sedang dibaca">Sedang Dibaca</button>
          <button class="btn-add-to-shelf" data-status="done"    aria-label="Tandai sudah selesai">Selesai</button>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// Tambah manual
// ============================================================
function initTambahManual() {
  const btnToggle = document.getElementById('btn-tambah-manual');
  const form      = document.getElementById('form-tambah-manual');
  const btnBatal  = document.getElementById('btn-batal-manual');

  btnToggle.addEventListener('click', () => {
    const isHidden = form.classList.contains('hidden');
    form.classList.toggle('hidden', !isHidden);
    btnToggle.setAttribute('aria-expanded', isHidden);
    if (isHidden) form.querySelector('input').focus();
  });

  btnBatal.addEventListener('click', () => {
    form.classList.add('hidden');
    btnToggle.setAttribute('aria-expanded', 'false');
    form.reset();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!requireLogin('cari')) return;

    const btn     = form.querySelector('[type="submit"]');
    const payload = {
      title:     form.title.value.trim(),
      author:    form.author.value.trim(),
      pages:     parseInt(form.pages.value) || 0,
      genre:     form.genre.value.trim(),
      cover_url: form.cover_url.value.trim(),
      status:    form.status.value,
    };

    if (!payload.title) { UI.toast('Judul buku wajib diisi.', 'error'); return; }

    try {
      UI.setButtonLoading(btn, true);
      await API.books.add(payload);
      UI.toast(`"${payload.title}" berhasil ditambahkan ke rak.`, 'success');
      form.reset();
      form.classList.add('hidden');
      btnToggle.setAttribute('aria-expanded', 'false');
    } catch (err) {
      UI.toast(err.message || 'Gagal menambahkan buku.', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  });
}

// ============================================================
// EVENTS GLOBAL
// ============================================================
function initEvents() {
  // ---- Nav links ----
  document.querySelectorAll('[data-section]').forEach(el => {
    el.addEventListener('click', e => {
      const section = el.dataset.section;
      if (!section) return;

      // Jangan ikuti href jika SPA section
      if (el.tagName === 'A') e.preventDefault();

      // Guard privat
      const privateSections = ['beranda', 'rak', 'profil', 'pencapaian', 'cari', 'admin'];
      if (privateSections.includes(section) && !currentUser) {
        UI.toast('Silakan masuk terlebih dahulu.', 'info');
        navigate('login');
        closeMobileMenu();
        return;
      }

      navigate(section);
      closeMobileMenu();
    });
  });

  // Navigasi browser back/forward
  window.addEventListener('popstate', () => {
    resolveRoute();
  });

  // ---- Auth: login ----
  document.getElementById('form-login')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (busyFetch) return;
    busyFetch = true;

    const btn   = document.getElementById('btn-submit-login');
    const email = document.getElementById('login-email').value.trim();
    const pwd   = document.getElementById('login-password').value;

    UI.setButtonLoading(btn, true);
    try {
      const { user } = await API.auth.login({ email, password: pwd });
      currentUser = user;
      setLoggedInUI(true);
      UI.toast(`Selamat datang, ${user.name}!`, 'success');
      navigate('beranda');
    } catch (err) {
      UI.toast(err.message || 'Login gagal.', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
      busyFetch = false;
    }
  });

  // ---- Auth: daftar ----
  document.getElementById('form-daftar')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (busyFetch) return;
    busyFetch = true;

    const btn      = document.getElementById('btn-submit-daftar');
    const name     = document.getElementById('daftar-name').value.trim();
    const username = document.getElementById('daftar-username').value.trim();
    const email    = document.getElementById('daftar-email').value.trim();
    const pwd      = document.getElementById('daftar-password').value;

    UI.setButtonLoading(btn, true);
    try {
      const { user } = await API.auth.register({ name, username, email, password: pwd });
      currentUser = user;
      setLoggedInUI(true);
      UI.toast(`Akun berhasil dibuat. Selamat membaca, ${user.name}!`, 'success');
      navigate('beranda');
    } catch (err) {
      UI.toast(err.message || 'Pendaftaran gagal.', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
      busyFetch = false;
    }
  });

  // ---- Auth tab switch ----
  document.querySelectorAll('[data-switch-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.switchTab;
      switchAuthTab(target);
    });
  });

  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.id === 'tab-btn-login' ? 'login' : 'daftar';
      switchAuthTab(target);
    });
  });

  // ---- Logout ----
  ['btn-logout', 'btn-logout-mobile'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', async () => {
      try {
        await API.auth.logout();
        currentUser = null;
        setLoggedInUI(false);
        UI.toast('Berhasil keluar.', 'info');
        navigate('login');
        closeMobileMenu();
      } catch {
        UI.toast('Gagal keluar. Coba lagi.', 'error');
      }
    });
  });

  // ---- Tab Rak ----
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => loadRak(btn.dataset.status));
  });

  // ---- Modal Selesai: rating bintang ----
  document.querySelectorAll('.star-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedRating = parseInt(btn.dataset.value);
      document.getElementById('selesai-rating').value = selectedRating;
      setStars(selectedRating);
    });

    // Hover preview
    btn.addEventListener('mouseenter', () => setStars(parseInt(btn.dataset.value)));
    btn.addEventListener('mouseleave', () => setStars(selectedRating));
  });

  // ---- Modal Selesai: submit ----
  document.getElementById('form-selesai')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (busyFetch) return;
    busyFetch = true;

    const btn        = document.getElementById('btn-submit-selesai');
    const bookId     = document.getElementById('selesai-book-id').value;
    const rating     = parseInt(document.getElementById('selesai-rating').value) || null;
    const review     = document.getElementById('selesai-review').value.trim();
    const finishedAt = document.getElementById('selesai-tanggal').value;

    UI.setButtonLoading(btn, true);
    try {
      const result = await API.books.finish(bookId, { rating, review, finished_at: finishedAt });
      UI.closeModal(document.getElementById('modal-selesai'));
      UI.showReward(result);
      UI.toast('Buku selesai dibaca!', 'success');
      loadRak(currentRakStatus);
      // Update stats header jika ada
      currentUser = result.updatedUser || currentUser;
    } catch (err) {
      UI.toast(err.message || 'Gagal menandai selesai.', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
      busyFetch = false;
    }
  });

  // ---- Modal Selesai: tutup ----
  document.getElementById('modal-selesai-close')?.addEventListener('click', () => {
    UI.closeModal(document.getElementById('modal-selesai'));
  });

  // ---- Modal Detail Buku: tutup ----
  document.getElementById('modal-detail-close')?.addEventListener('click', () => {
    UI.closeModal(document.getElementById('modal-detail-buku'));
  });

  // ---- Modal Edit Profil ----
  document.getElementById('btn-edit-profil')?.addEventListener('click', () => {
    if (!currentUser) return;
    document.getElementById('edit-name').value  = currentUser.name || '';
    document.getElementById('edit-bio').value   = currentUser.bio  || '';
    document.getElementById('edit-goal').value  = currentUser.monthly_goal || 3;
    UI.openModal(document.getElementById('modal-edit-profil'));
  });

  document.getElementById('modal-edit-profil-close')?.addEventListener('click', () => {
    UI.closeModal(document.getElementById('modal-edit-profil'));
  });

  document.getElementById('form-edit-profil')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn  = e.target.querySelector('[type="submit"]');
    const data = {
      name:         document.getElementById('edit-name').value.trim(),
      bio:          document.getElementById('edit-bio').value.trim(),
      monthly_goal: parseInt(document.getElementById('edit-goal').value) || 3,
    };

    UI.setButtonLoading(btn, true);
    try {
      const { user } = await API.profile.update(data);
      currentUser = { ...currentUser, ...user };
      UI.closeModal(document.getElementById('modal-edit-profil'));
      UI.toast('Profil berhasil diperbarui.', 'success');
      loadProfil();
    } catch (err) {
      UI.toast(err.message || 'Gagal memperbarui profil.', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  });

  // ---- Upload avatar ----
  document.getElementById('btn-edit-avatar')?.addEventListener('click', () => {
    document.getElementById('input-avatar').click();
  });

  document.getElementById('input-avatar')?.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      UI.toast('Pilih file gambar.', 'error');
      return;
    }

    const form = new FormData();
    form.append('avatar', file);

    try {
      UI.toast('Mengunggah foto profil...', 'info');
      const { avatarUrl } = await API.profile.uploadAvatar(form);
      document.getElementById('profil-avatar').src = avatarUrl;
      currentUser.avatar_url = avatarUrl;
      UI.toast('Foto profil diperbarui.', 'success');
    } catch (err) {
      UI.toast(err.message || 'Gagal mengunggah foto.', 'error');
    }

    // Reset input agar bisa pilih file yang sama lagi
    e.target.value = '';
  });

  // ---- Salin link profil ----
  document.getElementById('btn-salin-profil')?.addEventListener('click', () => {
    if (currentUser) copyProfilLink(currentUser.username);
  });

  // Retry admin
  document.getElementById('btn-admin-retry')?.addEventListener('click', loadAdmin);
  document.getElementById('modal-admin-close')?.addEventListener('click', () => {
    UI.closeModal(document.getElementById('modal-admin-user'));
  });

  // Filter tabel admin
  document.getElementById('admin-search')?.addEventListener('input', filterAdminTable);

  // ---- Tema gelap/terang ----
  const btnTema = document.getElementById('btn-tema');
  btnTema?.addEventListener('click', () => {
    const html = document.documentElement;
    const isDark = html.classList.contains('dark');
    html.classList.toggle('dark', !isDark);
    html.classList.toggle('light', isDark);
    btnTema.setAttribute('aria-label', isDark ? 'Aktifkan mode gelap' : 'Aktifkan mode terang');
  });

  // Inisialisasi tema dari preferensi sistem
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
    document.documentElement.classList.add('dark');
  }

  // ---- Mobile menu ----
  document.getElementById('nav-toggle')?.addEventListener('click', openMobileMenu);
  document.getElementById('mobile-menu-close')?.addEventListener('click', closeMobileMenu);
  document.getElementById('mobile-overlay')?.addEventListener('click', closeMobileMenu);

  // Retry rak
  document.getElementById('btn-rak-retry')?.addEventListener('click', () => loadRak(currentRakStatus));
}

function switchAuthTab(tab) {
  const loginPanel   = document.getElementById('tab-login');
  const daftarPanel  = document.getElementById('tab-daftar');
  const loginBtn     = document.getElementById('tab-btn-login');
  const daftarBtn    = document.getElementById('tab-btn-daftar');

  const isLogin = tab === 'login';

  loginPanel.hidden  = !isLogin;
  daftarPanel.hidden = isLogin;

  loginBtn.classList.toggle('active', isLogin);
  loginBtn.setAttribute('aria-selected', isLogin);
  daftarBtn.classList.toggle('active', !isLogin);
  daftarBtn.setAttribute('aria-selected', !isLogin);

  // Fokus ke field pertama
  const form = isLogin ? document.getElementById('form-login') : document.getElementById('form-daftar');
  form?.querySelector('input')?.focus();
}

// ============================================================
// Mobile menu helpers
// ============================================================
function openMobileMenu() {
  const menu   = document.getElementById('mobile-menu');
  const toggle = document.getElementById('nav-toggle');
  menu.hidden  = false;
  toggle.setAttribute('aria-expanded', 'true');

  // Fokus ke tombol close
  setTimeout(() => document.getElementById('mobile-menu-close')?.focus(), 50);

  // Escape untuk tutup
  function onKey(e) {
    if (e.key === 'Escape') {
      closeMobileMenu();
      document.removeEventListener('keydown', onKey);
    }
  }
  document.addEventListener('keydown', onKey);
}

function closeMobileMenu() {
  const menu   = document.getElementById('mobile-menu');
  const toggle = document.getElementById('nav-toggle');
  menu.hidden  = true;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.focus();
}

function renderBadgeIcon(icon) {
  if (!icon) return '<i class="fa-solid fa-award" aria-hidden="true"></i>';
  if (icon.startsWith('fa-')) return `<i class="${escHtml(icon)}" aria-hidden="true"></i>`;
  return escHtml(icon);
}

// ============================================================
// Utility: escape HTML (mencegah XSS)
// ============================================================
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ============================================================
// ADMIN PANEL
// ============================================================
let allAdminUsers = [];

async function loadAdmin() {
  if (!currentUser) { navigate('login'); return; }

  const loadEl  = document.getElementById('admin-loading');
  const errEl   = document.getElementById('admin-error');
  const tbody   = document.getElementById('admin-users-tbody');
  const emptyEl = document.getElementById('admin-empty');

  loadEl?.classList.remove('hidden');
  errEl?.classList.add('hidden');

  try {
    const [statsRes, usersRes] = await Promise.all([
      API.admin.stats(),
      API.admin.users(),
    ]);

    loadEl?.classList.add('hidden');

    document.getElementById('admin-stat-users').textContent  = UI.formatNumber(statsRes.totalUsers);
    document.getElementById('admin-stat-books').textContent  = UI.formatNumber(statsRes.totalBooks);
    document.getElementById('admin-stat-done').textContent   = UI.formatNumber(statsRes.totalDone);
    document.getElementById('admin-stat-badges').textContent = UI.formatNumber(statsRes.totalBadges);

    allAdminUsers = usersRes.users || [];

    if (allAdminUsers.length === 0) {
      emptyEl?.classList.remove('hidden');
      if (tbody) tbody.innerHTML = '';
      return;
    }

    emptyEl?.classList.add('hidden');
    renderAdminTable(allAdminUsers);

  } catch (err) {
    loadEl?.classList.add('hidden');
    const msgEl = document.getElementById('admin-error-msg');
    if (msgEl) msgEl.textContent =
      err.status === 403 ? 'Akses ditolak. Hanya admin yang dapat masuk.' : (err.message || 'Gagal memuat data admin.');
    errEl?.classList.remove('hidden');
  }
}

function renderAdminTable(users) {
  const tbody = document.getElementById('admin-users-tbody');
  if (!tbody) return;

  tbody.innerHTML = users.map(u => `
    <tr>
      <td>
        <div class="admin-user-cell">
          <img src="${UI.avatarSrc(u.avatar_url, u.name)}" alt="" class="admin-avatar-sm" width="32" height="32" loading="lazy">
          <div>
            <div>${escHtml(u.name)}</div>
            <div class="admin-username">@${escHtml(u.username)}</div>
          </div>
        </div>
      </td>
      <td>${escHtml(u.email)}</td>
      <td><span class="admin-level-badge">Lv.${u.level}</span></td>
      <td>${UI.formatNumber(u.xp)}</td>
      <td>${u.streak}</td>
      <td>${UI.formatNumber(u.monthly_goal || 3)}</td>
      <td>${UI.formatDate(u.created_at)}</td>
      <td>
        <button class="btn-secondary btn-sm btn-admin-detail" data-id="${u.id}" aria-label="Lihat detail ${escHtml(u.name)}">Detail</button>
        <button class="btn-danger btn-sm btn-admin-delete" data-id="${u.id}" data-name="${escHtml(u.name)}" aria-label="Hapus ${escHtml(u.name)}" style="margin-left:4px">Hapus</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.btn-admin-detail').forEach(btn => {
    btn.addEventListener('click', () => openAdminUserDetail(btn.dataset.id));
  });
  tbody.querySelectorAll('.btn-admin-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Yakin hapus pengguna "${btn.dataset.name}"? Semua buku mereka ikut terhapus.`)) return;
      try {
        await API.admin.deleteUser(btn.dataset.id);
        UI.toast('Pengguna berhasil dihapus.', 'success');
        loadAdmin();
      } catch (err) {
        UI.toast(err.message || 'Gagal menghapus pengguna.', 'error');
      }
    });
  });
}

function filterAdminTable() {
  const q = (document.getElementById('admin-search')?.value || '').toLowerCase();
  if (!q) {
    renderAdminTable(allAdminUsers);
    return;
  }
  const filtered = allAdminUsers.filter(u =>
    (u.name || '').toLowerCase().includes(q) ||
    (u.username || '').toLowerCase().includes(q) ||
    (u.email || '').toLowerCase().includes(q)
  );
  renderAdminTable(filtered);
}

async function openAdminUserDetail(userId) {
  const modal    = document.getElementById('modal-admin-user');
  const detailEl = document.getElementById('admin-user-detail');
  if (!modal || !detailEl) return;

  detailEl.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Memuat...</p></div>';
  UI.openModal(modal);

  try {
    const { user, books, stats } = await API.admin.userDetail(userId);
    const titleEl = document.getElementById('modal-admin-title');
    if (titleEl) titleEl.textContent = user.name;

    const statusLabel = { done: 'Selesai', reading: 'Dibaca', want: 'Mau Dibaca' };

    detailEl.innerHTML = `
      <div class="admin-detail-grid">
        <div class="admin-detail-item"><span class="admin-detail-label">Email</span><span class="admin-detail-value">${escHtml(user.email)}</span></div>
        <div class="admin-detail-item"><span class="admin-detail-label">Username</span><span class="admin-detail-value">@${escHtml(user.username)}</span></div>
        <div class="admin-detail-item"><span class="admin-detail-label">Level</span><span class="admin-detail-value">${user.level}</span></div>
        <div class="admin-detail-item"><span class="admin-detail-label">XP</span><span class="admin-detail-value">${UI.formatNumber(user.xp)}</span></div>
        <div class="admin-detail-item"><span class="admin-detail-label">Streak</span><span class="admin-detail-value">${user.streak} hari</span></div>
        <div class="admin-detail-item"><span class="admin-detail-label">Buku Selesai</span><span class="admin-detail-value">${stats.totalDone}</span></div>
        <div class="admin-detail-item"><span class="admin-detail-label">Total Halaman</span><span class="admin-detail-value">${UI.formatNumber(stats.totalPages)}</span></div>
        <div class="admin-detail-item"><span class="admin-detail-label">Bergabung</span><span class="admin-detail-value">${UI.formatDate(user.created_at)}</span></div>
      </div>
      <h3 class="section-title" style="margin-bottom:var(--space-3)">Daftar Buku (${stats.totalBooks})</h3>
      <div class="admin-books-list">
        ${books.length === 0
          ? '<p style="color:var(--text-muted);font-size:.875rem">Belum ada buku.</p>'
          : books.map(b => `
              <div class="admin-book-row">
                <span class="admin-book-status status-${b.status}">${statusLabel[b.status] || b.status}</span>
                <span>${escHtml(b.title)}</span>
                ${b.rating ? `<span style="color:var(--gold);margin-left:auto">${'★'.repeat(b.rating)}</span>` : ''}
              </div>
            `).join('')
        }
      </div>
    `;
  } catch (err) {
    detailEl.innerHTML = `<div class="error-state"><p>${escHtml(err.message || 'Gagal memuat detail.')}</p></div>`;
  }
}

// ============================================================
// BOOT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  initEvents();
  initSearch();
  initTambahManual();
  init();
});
