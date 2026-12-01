// src/lib/rewards.js
// Logika perhitungan XP, level, streak, dan badge
// Semua kalkulasi reward HANYA di server agar tidak bisa dimanipulasi

const supabase = require('./supabase');

// ============================================================
// Konfigurasi XP
// ============================================================
const XP_PER_BOOK      = 50;   // XP dasar per buku selesai
const XP_PER_10_PAGES  = 1;    // XP per 10 halaman
const XP_REVIEW_BONUS  = 10;   // Bonus jika menulis ulasan

// ============================================================
// Konfigurasi Level
// XP yang dibutuhkan untuk naik ke level berikutnya (kurva bertahap)
// ============================================================
const LEVEL_THRESHOLDS = [
  { level: 1,  minXp: 0,    title: 'Pembaca Pemula'   },
  { level: 2,  minXp: 100,  title: 'Penjelajah Halaman' },
  { level: 3,  minXp: 300,  title: 'Kutu Buku'         },
  { level: 4,  minXp: 700,  title: 'Pustakawan'         },
  { level: 5,  minXp: 1500, title: 'Legenda Literasi'  },
];

// ============================================================
// Konfigurasi Badge
// ============================================================
const BADGE_DEFINITIONS = [
  {
    id:          'buku_pertama',
    name:        'Buku Pertama',
    description: 'Selesaikan buku pertama Anda',
    icon:        'fa-solid fa-book-open',
    check: (stats) => stats.totalDone >= 1,
  },
  {
    id:          '5_buku',
    name:        'Pembaca Aktif',
    description: 'Selesaikan 5 buku',
    icon:        'fa-solid fa-book',
    check: (stats) => stats.totalDone >= 5,
  },
  {
    id:          '10_buku',
    name:        'Perpustakaan Mini',
    description: 'Selesaikan 10 buku',
    icon:        'fa-solid fa-landmark',
    check: (stats) => stats.totalDone >= 10,
  },
  {
    id:          '25_buku',
    name:        'Kolektor Cerita',
    description: 'Selesaikan 25 buku',
    icon:        'fa-solid fa-box-archive',
    check: (stats) => stats.totalDone >= 25,
  },
  {
    id:          '50_buku',
    name:        'Arsiparis',
    description: 'Selesaikan 50 buku',
    icon:        'fa-solid fa-trophy',
    check: (stats) => stats.totalDone >= 50,
  },
  {
    id:          'streak_7',
    name:        'Pembaca Rutin',
    description: 'Streak membaca 7 hari berturut-turut',
    icon:        'fa-solid fa-fire',
    check: (stats) => stats.streak >= 7,
  },
  {
    id:          'streak_30',
    name:        'Penjaga Halaman',
    description: 'Streak membaca 30 hari berturut-turut',
    icon:        'fa-solid fa-bolt',
    check: (stats) => stats.streak >= 30,
  },
  {
    id:          'kutu_buku',
    name:        'Kutu Buku Sejati',
    description: 'Baca lebih dari 1000 halaman total',
    icon:        'fa-solid fa-book-open-reader',
    check: (stats) => stats.totalPages >= 1000,
  },
  {
    id:          'kolektor_genre',
    name:        'Penjelajah Genre',
    description: 'Baca buku dari 3 genre berbeda',
    icon:        'fa-solid fa-compass',
    check: (stats) => stats.uniqueGenres >= 3,
  },
  {
    id:          'kritikus',
    name:        'Kritikus Sastra',
    description: 'Tulis 10 ulasan buku',
    icon:        'fa-solid fa-pen-nib',
    check: (stats) => stats.totalReviews >= 10,
  },
];

// ============================================================
// Hitung level dari total XP
// ============================================================
function calculateLevel(totalXp) {
  let currentLevel = LEVEL_THRESHOLDS[0];
  for (const threshold of LEVEL_THRESHOLDS) {
    if (totalXp >= threshold.minXp) {
      currentLevel = threshold;
    } else {
      break;
    }
  }
  return currentLevel;
}

// ============================================================
// Hitung XP yang dibutuhkan untuk level berikutnya
// ============================================================
function xpForNextLevel(totalXp) {
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (totalXp < LEVEL_THRESHOLDS[i].minXp) {
      return {
        nextLevelXp: LEVEL_THRESHOLDS[i].minXp,
        currentLevelXp: LEVEL_THRESHOLDS[i - 1]?.minXp || 0,
      };
    }
  }
  // Sudah level maksimal
  const maxLevel = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
  return { nextLevelXp: maxLevel.minXp, currentLevelXp: maxLevel.minXp };
}

// ============================================================
// Update streak harian
// ============================================================
function updateStreak(lastReadDate, currentStreak) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (!lastReadDate) {
    return { newStreak: 1, newDate: today.toISOString().split('T')[0] };
  }

  const last = new Date(lastReadDate);
  last.setHours(0, 0, 0, 0);

  const diffDays = Math.floor((today - last) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    // Sudah membaca hari ini, streak tidak berubah
    return { newStreak: currentStreak, newDate: lastReadDate };
  } else if (diffDays === 1) {
    // Hari berturut-turut, naik streak
    return { newStreak: currentStreak + 1, newDate: today.toISOString().split('T')[0] };
  } else {
    // Terlewat, reset streak
    return { newStreak: 1, newDate: today.toISOString().split('T')[0] };
  }
}

// ============================================================
// Proses reward setelah buku selesai
// Mengembalikan: { xpGained, newBadges, levelUp, updatedUser }
// ============================================================
async function processFinishReward(userId, book) {
  // Ambil data user saat ini
  const { data: user, error: userErr } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (userErr || !user) throw new Error('Gagal mengambil data pengguna');

  // Hitung XP yang didapat dari buku ini
  let xpGained = XP_PER_BOOK;
  const pageBonus = Math.floor((book.pages || 0) / 10) * XP_PER_10_PAGES;
  xpGained += pageBonus;
  if (book.review && book.review.trim().length > 0) {
    xpGained += XP_REVIEW_BONUS;
  }

  // Hitung streak
  const { newStreak, newDate } = updateStreak(user.last_read_date, user.streak);

  // Total XP baru
  const newXp = user.xp + xpGained;

  // Hitung level
  const oldLevelData = calculateLevel(user.xp);
  const newLevelData  = calculateLevel(newXp);
  const levelUp = newLevelData.level > oldLevelData.level;

  // Ambil statistik untuk cek badge
  const { data: allBooks } = await supabase
    .from('books')
    .select('genre, pages, review, status')
    .eq('user_id', userId);

  const doneBooks = (allBooks || []).filter(b => b.status === 'done');
  const totalDone    = doneBooks.length;
  const totalPages   = doneBooks.reduce((s, b) => s + (b.pages || 0), 0);
  const uniqueGenres = new Set(doneBooks.map(b => b.genre).filter(Boolean)).size;
  const totalReviews = doneBooks.filter(b => b.review && b.review.trim().length > 0).length;

  const stats = { totalDone, totalPages, uniqueGenres, totalReviews, streak: newStreak };

  // Ambil badge yang sudah dimiliki
  const { data: existingBadges } = await supabase
    .from('user_badges')
    .select('badge_id')
    .eq('user_id', userId);

  const ownedBadgeIds = new Set((existingBadges || []).map(b => b.badge_id));

  // Cek badge baru yang layak didapat
  const newBadges = [];
  for (const badge of BADGE_DEFINITIONS) {
    if (!ownedBadgeIds.has(badge.id) && badge.check(stats)) {
      newBadges.push(badge);
    }
  }

  // Simpan badge baru ke database
  if (newBadges.length > 0) {
    const badgeRows = newBadges.map(b => ({
      user_id:   userId,
      badge_id:  b.id,
      earned_at: new Date().toISOString(),
    }));
    await supabase.from('user_badges').insert(badgeRows);
  }

  // Update data user
  const { data: updatedUser, error: updateErr } = await supabase
    .from('users')
    .update({
      xp:             newXp,
      level:          newLevelData.level,
      streak:         newStreak,
      last_read_date: newDate,
    })
    .eq('id', userId)
    .select()
    .single();

  if (updateErr) throw new Error('Gagal memperbarui data pengguna');

  // Hapus data sensitif sebelum dikembalikan
  delete updatedUser.password_hash;

  return {
    xpGained,
    newBadges,
    levelUp,
    updatedUser,
    levelTitle: newLevelData.title,
  };
}

// ============================================================
// Ekspor fungsi dan konstanta yang dibutuhkan
// ============================================================
module.exports = {
  processFinishReward,
  calculateLevel,
  xpForNextLevel,
  BADGE_DEFINITIONS,
  LEVEL_THRESHOLDS,
};
