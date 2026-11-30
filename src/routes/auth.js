// src/routes/auth.js
// Route autentikasi: register, login, logout, me

const express  = require('express');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const supabase  = require('../lib/supabase');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Rate limit khusus untuk endpoint auth (mencegah brute force)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max:      10,              // maks 10 permintaan per IP
  message:  { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

// ============================================================
// Validasi sederhana (tanpa library eksternal berat)
// ============================================================
function validateRegister(body) {
  const { email, username, password, name } = body;
  const errors = [];

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Email tidak valid');
  }
  if (!username || !/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    errors.push('Username harus 3-20 karakter, hanya huruf, angka, dan underscore');
  }
  if (!password || password.length < 8) {
    errors.push('Password minimal 8 karakter');
  }
  if (!name || name.trim().length < 2) {
    errors.push('Nama minimal 2 karakter');
  }

  return errors;
}

// ============================================================
// POST /api/auth/register
// ============================================================
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const errors = validateRegister(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0] });
    }

    const { email, username, password, name } = req.body;

    // Cek apakah email atau username sudah dipakai
    const { data: existing } = await supabase
      .from('users')
      .select('id, email, username')
      .or(`email.eq.${email.toLowerCase()},username.eq.${username.toLowerCase()}`)
      .limit(1);

    if (existing && existing.length > 0) {
      const dup = existing[0];
      if (dup.email === email.toLowerCase()) {
        return res.status(409).json({ error: 'Email sudah terdaftar' });
      }
      return res.status(409).json({ error: 'Username sudah dipakai' });
    }

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Buat user baru
    const { data: newUser, error: insertErr } = await supabase
      .from('users')
      .insert({
        email:         email.toLowerCase(),
        username:      username.toLowerCase(),
        password_hash: passwordHash,
        name:          name.trim(),
      })
      .select('id, email, username, name, xp, level, streak, created_at')
      .single();

    if (insertErr) {
      console.error('Insert user error:', insertErr);
      return res.status(500).json({ error: 'Gagal membuat akun. Coba lagi.' });
    }

    // Buat JWT dan set cookie
    const token = jwt.sign(
      { id: newUser.id, email: newUser.email, username: newUser.username },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge:   7 * 24 * 60 * 60 * 1000, // 7 hari
    });

    return res.status(201).json({ user: newUser });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/auth/login
// ============================================================
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email dan password wajib diisi' });
    }

    // Cari user berdasarkan email
    const { data: user, error: findErr } = await supabase
      .from('users')
      .select('*')
      .eq('email', email.toLowerCase())
      .single();

    if (findErr || !user) {
      // Pesan umum agar tidak bocorkan apakah email terdaftar
      return res.status(401).json({ error: 'Email atau password salah' });
    }

    // Verifikasi password
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Email atau password salah' });
    }

    // Buat JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge:   7 * 24 * 60 * 60 * 1000,
    });

    // Jangan kirim password_hash ke client
    const { password_hash, ...safeUser } = user;

    return res.json({ user: safeUser });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/auth/logout
// ============================================================
router.post('/logout', (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  });
  return res.json({ message: 'Berhasil keluar' });
});

// ============================================================
// GET /api/auth/me – cek sesi aktif
// ============================================================
router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, username, name, bio, avatar_url, monthly_goal, xp, level, streak, last_read_date, created_at')
      .eq('id', req.user.id)
      .single();

    if (error || !user) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    }

    return res.json({ user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
