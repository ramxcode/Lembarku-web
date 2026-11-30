// src/routes/profile.js
// Route profil pengguna: lihat, edit, upload avatar, profil publik

const express  = require('express');
const multer   = require('multer');
const supabase = require('../lib/supabase');
const authMiddleware = require('../middleware/auth');
const { BADGE_DEFINITIONS } = require('../lib/rewards');

const router = express.Router();

// Multer: simpan di memory (tidak ke disk), lalu upload ke Supabase Storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 2 * 1024 * 1024 }, // maks 2MB
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Hanya file gambar yang diizinkan'));
    }
    cb(null, true);
  },
});

// ============================================================
// GET /api/profile/me – profil sendiri (memerlukan login)
// ============================================================
router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, username, name, bio, avatar_url, monthly_goal, xp, level, streak, last_read_date, created_at')
      .eq('id', req.user.id)
      .single();

    if (error || !user) {
      return res.status(404).json({ error: 'Profil tidak ditemukan' });
    }

    return res.json({ user });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// PATCH /api/profile/me – edit profil
// ============================================================
router.patch('/me', authMiddleware, async (req, res, next) => {
  try {
    const { name, bio, monthly_goal } = req.body;

    const updates = {};
    if (name !== undefined)         updates.name         = name.trim();
    if (bio  !== undefined)         updates.bio          = bio.trim();
    if (monthly_goal !== undefined) {
      const goal = parseInt(monthly_goal);
      if (isNaN(goal) || goal < 1 || goal > 100) {
        return res.status(400).json({ error: 'Target bulanan harus antara 1 dan 100' });
      }
      updates.monthly_goal = goal;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Tidak ada data yang diubah' });
    }

    const { data: user, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', req.user.id)
      .select('id, email, username, name, bio, avatar_url, monthly_goal, xp, level, streak')
      .single();

    if (error) throw error;

    return res.json({ user });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/profile/avatar – upload foto profil
// ============================================================
router.post('/avatar', authMiddleware, upload.single('avatar'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'File avatar wajib diunggah' });
    }

    const fileExt  = req.file.mimetype.split('/')[1] || 'jpg';
    const fileName = `${req.user.id}.${fileExt}`;
    const filePath = `avatars/${fileName}`;

    // Upload ke Supabase Storage bucket "avatars"
    const { error: uploadErr } = await supabase.storage
      .from('avatars')
      .upload(filePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: true, // timpa jika sudah ada
      });

    if (uploadErr) {
      console.error('Storage upload error:', uploadErr);
      return res.status(500).json({ error: 'Gagal mengunggah foto profil' });
    }

    // Ambil URL publik
    const { data: publicData } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    const avatarUrl = publicData.publicUrl;

    // Simpan URL ke database user
    const { data: user, error: updateErr } = await supabase
      .from('users')
      .update({ avatar_url: avatarUrl })
      .eq('id', req.user.id)
      .select('id, avatar_url')
      .single();

    if (updateErr) throw updateErr;

    return res.json({ avatarUrl: user.avatar_url });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/profile/:username – profil PUBLIK (tanpa login)
// ============================================================
router.get('/:username', async (req, res, next) => {
  try {
    const { username } = req.params;

    // Ambil data user (tanpa email dan password_hash)
    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('id, username, name, bio, avatar_url, xp, level, streak, monthly_goal, created_at')
      .eq('username', username.toLowerCase())
      .single();

    if (userErr || !user) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    }

    // Buku yang sudah selesai (untuk grid cover)
    const { data: doneBooks } = await supabase
      .from('books')
      .select('id, title, author, cover_url, rating, review, finished_at, genre, pages')
      .eq('user_id', user.id)
      .eq('status', 'done')
      .order('finished_at', { ascending: false });

    // Statistik
    const totalDone  = doneBooks?.length || 0;
    const totalPages = (doneBooks || []).reduce((s, b) => s + (b.pages || 0), 0);

    // Hitung buku bulan ini
    const now         = new Date();
    const monthStart  = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const booksThisMonth = (doneBooks || []).filter(b =>
      b.finished_at && b.finished_at >= monthStart.split('T')[0]
    ).length;

    // Badge yang dimiliki
    const { data: earnedBadges } = await supabase
      .from('user_badges')
      .select('badge_id, earned_at')
      .eq('user_id', user.id)
      .order('earned_at', { ascending: false });

    const earnedIds = new Set((earnedBadges || []).map(b => b.badge_id));
    const badges = BADGE_DEFINITIONS.map(b => ({
      ...b,
      earned:    earnedIds.has(b.id),
      earned_at: (earnedBadges || []).find(e => e.badge_id === b.id)?.earned_at || null,
      check:     undefined, // jangan kirim fungsi ke client
    }));

    return res.json({
      user,
      books: doneBooks || [],
      badges,
      stats: {
        totalDone,
        totalPages,
        booksThisMonth,
        monthlyGoal: user.monthly_goal,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
