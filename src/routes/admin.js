// src/routes/admin.js
// Route admin – hanya bisa diakses dengan email & password admin dari env
// Tidak mengubah logika auth atau route lain yang sudah ada

const express  = require('express');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const supabase = require('../lib/supabase');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// ============================================================
// Middleware: pastikan user adalah admin
// Admin ditentukan dari ADMIN_EMAIL di environment variable
// ============================================================
function adminOnly(req, res, next) {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) {
    return res.status(403).json({ error: 'Admin tidak dikonfigurasi.' });
  }
  if (req.user.email !== adminEmail) {
    return res.status(403).json({ error: 'Akses ditolak. Hanya admin.' });
  }
  next();
}

// ============================================================
// GET /api/admin/users – daftar semua user (tanpa password_hash)
// ============================================================
router.get('/users', authMiddleware, adminOnly, async (req, res, next) => {
  try {
    const { data: users, error } = await supabase
      .from('users')
      .select('id, email, username, name, bio, avatar_url, monthly_goal, xp, level, streak, last_read_date, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return res.json({ users: users || [] });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/admin/users/:id – detail satu user + statistik bukunya
// ============================================================
router.get('/users/:id', authMiddleware, adminOnly, async (req, res, next) => {
  try {
    const { id } = req.params;

    const [userRes, booksRes, badgesRes] = await Promise.all([
      supabase.from('users')
        .select('id, email, username, name, bio, avatar_url, monthly_goal, xp, level, streak, last_read_date, created_at')
        .eq('id', id).single(),
      supabase.from('books')
        .select('id, title, author, status, pages, current_page, rating, finished_at, created_at')
        .eq('user_id', id).order('created_at', { ascending: false }),
      supabase.from('user_badges')
        .select('badge_id, earned_at')
        .eq('user_id', id),
    ]);

    if (userRes.error || !userRes.data) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    }

    const books   = booksRes.data  || [];
    const badges  = badgesRes.data || [];
    const totalDone  = books.filter(b => b.status === 'done').length;
    const totalPages = books.filter(b => b.status === 'done')
      .reduce((s, b) => s + (b.pages || 0), 0);

    return res.json({
      user:  userRes.data,
      books,
      badges,
      stats: { totalDone, totalPages, totalBooks: books.length },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/admin/stats – statistik global aplikasi
// ============================================================
router.get('/stats', authMiddleware, adminOnly, async (req, res, next) => {
  try {
    const [usersRes, booksRes, badgesRes] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.from('books').select('status', { count: 'exact' }),
      supabase.from('user_badges').select('id', { count: 'exact', head: true }),
    ]);

    const books    = booksRes.data || [];
    const doneBooks = books.filter(b => b.status === 'done').length;

    return res.json({
      totalUsers:  usersRes.count  || 0,
      totalBooks:  books.length,
      totalDone:   doneBooks,
      totalBadges: badgesRes.count || 0,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// DELETE /api/admin/users/:id – hapus user (berserta bukunya via cascade)
// ============================================================
router.delete('/users/:id', authMiddleware, adminOnly, async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminEmail = process.env.ADMIN_EMAIL;

    // Cegah admin menghapus dirinya sendiri
    const { data: target } = await supabase
      .from('users').select('email').eq('id', id).single();
    if (target?.email === adminEmail) {
      return res.status(400).json({ error: 'Admin tidak bisa menghapus akun sendiri.' });
    }

    const { error } = await supabase.from('users').delete().eq('id', id);
    if (error) throw error;
    return res.json({ message: 'Pengguna berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
