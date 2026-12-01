-- Ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- Tabel users
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT UNIQUE NOT NULL,
  password_hash   TEXT NOT NULL,
  username        TEXT UNIQUE NOT NULL,
  name            TEXT NOT NULL,
  bio             TEXT DEFAULT '',
  avatar_url      TEXT DEFAULT '',
  monthly_goal    INT DEFAULT 3 CHECK (monthly_goal > 0),
  xp              INT DEFAULT 0 CHECK (xp >= 0),
  level           INT DEFAULT 1 CHECK (level >= 1),
  streak          INT DEFAULT 0 CHECK (streak >= 0),
  last_read_date  DATE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Tabel books
-- ============================================================
CREATE TABLE IF NOT EXISTS books (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  author          TEXT NOT NULL DEFAULT 'Tidak diketahui',
  cover_url       TEXT DEFAULT '',
  pages           INT DEFAULT 0 CHECK (pages >= 0),
  genre           TEXT DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'want'
                  CHECK (status IN ('want', 'reading', 'done')),
  current_page    INT DEFAULT 0 CHECK (current_page >= 0),
  rating          INT CHECK (rating BETWEEN 1 AND 5),
  review          TEXT DEFAULT '',
  finished_at     DATE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Tabel user_badges
-- ============================================================
CREATE TABLE IF NOT EXISTS user_badges (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id    TEXT NOT NULL,
  earned_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, badge_id)
);

-- ============================================================
-- Index untuk performa query
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_books_user_status   ON books(user_id, status);
CREATE INDEX IF NOT EXISTS idx_books_user_id        ON books(user_id);
CREATE INDEX IF NOT EXISTS idx_users_username       ON users(username);
CREATE INDEX IF NOT EXISTS idx_user_badges_user_id  ON user_badges(user_id);

-- ============================================================
-- Row Level Security (RLS)
-- Backend memakai service role key sehingga melewati RLS,
-- tapi RLS tetap diaktifkan sebagai lapisan keamanan tambahan.
-- ============================================================
ALTER TABLE users       ENABLE ROW LEVEL SECURITY;
ALTER TABLE books       ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;

-- Policy: service role (backend) bisa akses semua
-- Ini ditangani otomatis oleh service role key Supabase.
-- Policy berikut memastikan akses langsung via anon key diblokir:

CREATE POLICY "Blokir akses anon ke users"
  ON users FOR ALL
  TO anon
  USING (false);

CREATE POLICY "Blokir akses anon ke books"
  ON books FOR ALL
  TO anon
  USING (false);

CREATE POLICY "Blokir akses anon ke user_badges"
  ON user_badges FOR ALL
  TO anon
  USING (false);

-- Berikan izin penuh ke service_role (diperlukan pada project Supabase baru
-- jika "Grant API access to new tables automatically" tidak dicentang)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.users, public.books, public.user_badges TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- ============================================================
-- Storage bucket "avatars" (buat via Supabase Dashboard atau SQL di bawah)
-- Catatan: Buat bucket "avatars" di Supabase Storage Dashboard
-- dengan setting Public bucket = true (untuk read publik)
-- ============================================================

-- Jalankan ini di SQL editor Supabase jika ingin membuat bucket via SQL:
-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('avatars', 'avatars', true)
-- ON CONFLICT (id) DO NOTHING;
