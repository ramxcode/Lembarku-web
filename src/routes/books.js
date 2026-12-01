// src/routes/books.js
// Route manajemen buku: tambah, lihat, update progres, selesaikan, hapus, search

const express  = require('express');
const supabase = require('../lib/supabase');
const authMiddleware = require('../middleware/auth');
const { processFinishReward } = require('../lib/rewards');

const router = express.Router();

// Semua route buku membutuhkan autentikasi
router.use(authMiddleware);

// ============================================================
// GET /api/books?status=want|reading|done
// ============================================================
router.get('/', async (req, res, next) => {
  try {
    const { status } = req.query;
    const validStatuses = ['want', 'reading', 'done'];

    let query = supabase
      .from('books')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (status && validStatuses.includes(status)) {
      query = query.eq('status', status);
    }

    const { data: books, error } = await query;

    if (error) throw error;

    return res.json({ books: books || [] });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/books/search?q=...
// Proxy ke Open Library Search API
// ============================================================
router.get('/search', async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res.status(400).json({ error: 'Kata kunci pencarian minimal 2 karakter' });
    }

    const encoded = encodeURIComponent(q.trim());
    const url = `https://openlibrary.org/search.json?q=${encoded}&fields=key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject&limit=15`;

    // Gunakan node-fetch atau fetch bawaan Node 18+
    const fetchFn = globalThis.fetch || require('node-fetch');
    const response = await fetchFn(url, {
      headers: { 'User-Agent': 'LembarKu-App/1.0' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return res.status(502).json({ error: 'Gagal mengambil data dari Open Library' });
    }

    const data = await response.json();

    // Format hasil yang relevan
    const books = (data.docs || []).map(doc => ({
      olKey:     doc.key,
      title:     doc.title || 'Tanpa Judul',
      author:    doc.author_name?.[0] || 'Penulis tidak diketahui',
      year:      doc.first_publish_year || null,
      coverId:   doc.cover_i || null,
      coverUrl:  doc.cover_i
                   ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
                   : '',
      pages:     doc.number_of_pages_median || 0,
      genre:     doc.subject?.[0] || '',
    }));

    return res.json({ books });
  } catch (err) {
    if (err.name === 'TimeoutError') {
      return res.status(504).json({ error: 'Pencarian buku timeout. Coba lagi.' });
    }
    next(err);
  }
});

// ============================================================
// POST /api/books – tambah buku ke rak
// ============================================================
router.post('/', async (req, res, next) => {
  try {
    const { title, author, cover_url, pages, genre, status } = req.body;

    if (!title || title.trim().length === 0) {
      return res.status(400).json({ error: 'Judul buku wajib diisi' });
    }

    const validStatuses = ['want', 'reading', 'done'];
    const bookStatus = validStatuses.includes(status) ? status : 'want';

    const { data: book, error } = await supabase
      .from('books')
      .insert({
        user_id:   req.user.id,
        title:     title.trim(),
        author:    (author || 'Penulis tidak diketahui').trim(),
        cover_url: cover_url || '',
        pages:     parseInt(pages) || 0,
        genre:     genre || '',
        status:    bookStatus,
      })
      .select()
      .single();

    if (error) throw error;

    return res.status(201).json({ book });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// PATCH /api/books/:id/progress – update halaman saat ini
// ============================================================
router.patch('/:id/progress', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { current_page } = req.body;

    if (current_page === undefined || isNaN(current_page)) {
      return res.status(400).json({ error: 'current_page wajib berupa angka' });
    }

    // Pastikan buku milik user ini
    const { data: existing, error: findErr } = await supabase
      .from('books')
      .select('id, pages, user_id')
      .eq('id', id)
      .eq('user_id', req.user.id)
      .single();

    if (findErr || !existing) {
      return res.status(404).json({ error: 'Buku tidak ditemukan' });
    }

    const page = Math.max(0, Math.min(parseInt(current_page), existing.pages || 9999));

    const { data: book, error } = await supabase
      .from('books')
      .update({
        current_page: page,
        status:       page > 0 ? 'reading' : 'reading',
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return res.json({ book });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/books/:id/finish – tandai buku selesai
// Menghitung XP, streak, dan badge di server
// ============================================================
router.post('/:id/finish', async (req, res, next) => {
  try {
    const { id }   = req.params;
    const { rating, review, finished_at } = req.body;

    // Validasi rating
    if (rating !== undefined && (isNaN(rating) || rating < 1 || rating > 5)) {
      return res.status(400).json({ error: 'Rating harus antara 1 dan 5' });
    }

    // Pastikan buku milik user ini
    const { data: existing, error: findErr } = await supabase
      .from('books')
      .select('*')
      .eq('id', id)
      .eq('user_id', req.user.id)
      .single();

    if (findErr || !existing) {
      return res.status(404).json({ error: 'Buku tidak ditemukan' });
    }

    if (existing.status === 'done') {
      return res.status(409).json({ error: 'Buku ini sudah ditandai selesai' });
    }

    const finishedDate = finished_at || new Date().toISOString().split('T')[0];

    // Update status buku
    const { data: book, error: updateErr } = await supabase
      .from('books')
      .update({
        status:       'done',
        rating:       rating || null,
        review:       review || '',
        finished_at:  finishedDate,
        current_page: existing.pages || existing.current_page,
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    // Hitung reward (XP, streak, badge) di server
    const reward = await processFinishReward(req.user.id, book);

    return res.json({
      book,
      xpGained:  reward.xpGained,
      newBadges: reward.newBadges,
      levelUp:   reward.levelUp,
      levelTitle: reward.levelTitle,
      updatedUser: reward.updatedUser,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// DELETE /api/books/:id
// ============================================================
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    const { error } = await supabase
      .from('books')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id);

    if (error) throw error;

    return res.json({ message: 'Buku berhasil dihapus' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
