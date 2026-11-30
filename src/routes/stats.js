// src/routes/stats.js
// Route statistik dan badge pengguna

const express  = require('express');
const supabase = require('../lib/supabase');
const authMiddleware = require('../middleware/auth');
const { BADGE_DEFINITIONS, calculateLevel, xpForNextLevel } = require('../lib/rewards');

const router = express.Router();

// Semua route stats membutuhkan autentikasi
router.use(authMiddleware);

// ============================================================
// GET /api/stats – statistik lengkap pengguna
// ============================================================
router.get('/', async (req, res, next) => {
  try {
    // Ambil semua buku user
    const { data: books, error: booksErr } = await supabase
      .from('books')
      .select('status, pages, genre, review, finished_at, created_at')
      .eq('user_id', req.user.id);

    if (booksErr) throw booksErr;

    const done    = (books || []).filter(b => b.status === 'done');
    const reading = (books || []).filter(b => b.status === 'reading');
    const want    = (books || []).filter(b => b.status === 'want');

    const totalPages = done.reduce((s, b) => s + (b.pages || 0), 0);

    // Buku selesai bulan ini
    const now        = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const doneThisMonth = done.filter(b => b.finished_at && b.finished_at >= monthStart).length;

    // Ambil data user (XP, level, streak)
    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('xp, level, streak, monthly_goal, last_read_date')
      .eq('id', req.user.id)
      .single();

    if (userErr) throw userErr;

    // Info level
    const levelData   = calculateLevel(user.xp);
    const nextLevelInfo = xpForNextLevel(user.xp);

    return res.json({
      totalBooks:      (books || []).length,
      totalDone:       done.length,
      totalReading:    reading.length,
      totalWant:       want.length,
      totalPages,
      doneThisMonth,
      monthlyGoal:     user.monthly_goal,
      xp:              user.xp,
      level:           user.level,
      levelTitle:      levelData.title,
      streak:          user.streak,
      lastReadDate:    user.last_read_date,
      nextLevelXp:     nextLevelInfo.nextLevelXp,
      currentLevelXp:  nextLevelInfo.currentLevelXp,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/badges – semua badge + status didapat/belum
// ============================================================
router.get('/badges', async (req, res, next) => {
  try {
    // Badge yang sudah dimiliki user
    const { data: earnedBadges, error } = await supabase
      .from('user_badges')
      .select('badge_id, earned_at')
      .eq('user_id', req.user.id);

    if (error) throw error;

    const earnedIds = new Set((earnedBadges || []).map(b => b.badge_id));

    // Merge dengan definisi badge (tanpa fungsi check)
    const badges = BADGE_DEFINITIONS.map(b => ({
      id:          b.id,
      name:        b.name,
      description: b.description,
      icon:        b.icon,
      earned:      earnedIds.has(b.id),
      earned_at:   (earnedBadges || []).find(e => e.badge_id === b.id)?.earned_at || null,
    }));

    return res.json({ badges });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
