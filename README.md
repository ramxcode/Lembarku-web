# LembarKu

Rak buku digital dengan sistem reward: catat bacaanmu, kumpulkan XP dan badge, dan tunjukkan koleksimu lewat profil publik.

---

## Fitur

- **Rak buku** dengan tiga status: Mau Dibaca, Sedang Dibaca, Selesai
- **Pencarian buku** via Open Library API (dengan cover otomatis)
- **Sistem reward**: XP per buku selesai, bonus halaman, bonus ulasan
- **Level & gelar**: Pembaca Pemula hingga Legenda Literasi
- **Streak harian**: naik setiap hari berturut-turut membaca
- **Badge**: 10 pencapaian berbeda
- **Profil publik** di `/u/{username}` yang bisa dibuka tanpa login
- **Grid cover** buku selesai di profil
- **Mode gelap/terang** sesuai preferensi sistem + toggle manual
- **Sesi via cookie httpOnly** (tidak ada token di localStorage)

---

## Tech Stack

| Lapisan     | Teknologi                        |
|-------------|----------------------------------|
| Frontend    | HTML, CSS, JavaScript vanilla    |
| Backend     | Express.js (Vercel Serverless)   |
| Database    | Supabase (PostgreSQL)            |
| Storage     | Supabase Storage (avatar)        |
| Auth        | JWT di cookie httpOnly           |
| Deploy      | Vercel                           |

---

## Langkah Setup

### 1. Buat Project Supabase

1. Buka [supabase.com](https://supabase.com) dan buat project baru.
2. Catat **Project URL** dan **Service Role Key** dari menu **Settings > API**.

### 2. Jalankan Schema SQL

1. Di dashboard Supabase, buka **SQL Editor**.
2. Salin isi file `supabase/schema.sql` ke editor.
3. Klik **Run** untuk membuat tabel dan index.

### 3. Buat Bucket Storage Avatar

1. Di dashboard Supabase, buka **Storage**.
2. Klik **New bucket**.
3. Nama bucket: `avatars`
4. Centang **Public bucket** (agar URL foto bisa diakses publik).
5. Klik **Save**.

   Atau jalankan SQL ini di SQL Editor:
   ```sql
   INSERT INTO storage.buckets (id, name, public)
   VALUES ('avatars', 'avatars', true)
   ON CONFLICT (id) DO NOTHING;
   ```

### 4. Isi Environment Variables

Salin `.env.example` menjadi `.env`:

```bash
cp .env.example .env
```

Edit `.env` dan isi semua nilai:

```
SUPABASE_URL=https://xxxxxxxxxxxxxxxxxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
JWT_SECRET=string_acak_panjang_minimal_64_karakter
NODE_ENV=development
```

Untuk membuat `JWT_SECRET` yang aman:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 5. Install Dependencies

```bash
npm install
```

### 6. Jalankan Lokal

```bash
npm run dev
```

Atau dengan Vercel CLI (direkomendasikan agar environment lebih mendekati production):

```bash
npm install -g vercel
vercel dev
```

Buka `http://localhost:3000` di browser.

### 7. Push ke GitHub

```bash
git init
git add .
git commit -m "Initial commit LembarKu"
git remote add origin https://github.com/username/lembarku.git
git push -u origin main
```

### 8. Deploy ke Vercel

1. Buka [vercel.com](https://vercel.com) dan login.
2. Klik **Add New Project**.
3. Import repository GitHub yang baru dibuat.
4. Di langkah **Configure Project**, tambahkan **Environment Variables**:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET`
   - `NODE_ENV` = `production`
5. Klik **Deploy**.

Setelah deploy, Vercel akan memberi URL produksi seperti `https://lembarku.vercel.app`.

---

## Struktur Proyek

```
/
├── public/
│   ├── index.html          # SPA utama
│   ├── css/
│   │   └── style.css       # Semua styling (CSS variables, responsive)
│   └── js/
│       ├── api.js          # Wrapper fetch ke /api/*
│       ├── ui.js           # Toast, modal, confetti, helper
│       └── app.js          # Routing, render, event handlers
│
├── api/
│   └── index.js            # Entry Express (diekspor untuk Vercel)
│
├── src/
│   ├── routes/
│   │   ├── auth.js         # Register, login, logout, me
│   │   ├── books.js        # CRUD buku + search + finish
│   │   ├── profile.js      # Profil sendiri + publik + avatar
│   │   └── stats.js        # Statistik + badge
│   ├── middleware/
│   │   ├── auth.js         # Verifikasi JWT dari cookie
│   │   └── errorHandler.js # Error handler terpusat
│   └── lib/
│       ├── supabase.js     # Klien Supabase (service role)
│       └── rewards.js      # Logika XP, level, streak, badge
│
├── supabase/
│   └── schema.sql          # Definisi tabel, index, RLS
│
├── server.js               # Dev server lokal (tidak dipakai Vercel)
├── vercel.json             # Konfigurasi routing Vercel
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

---

## Sistem Reward

| Aksi                     | XP        |
|--------------------------|-----------|
| Buku selesai dibaca      | +50 XP    |
| Per 10 halaman           | +1 XP     |
| Menulis ulasan           | +10 XP    |

| Level | Gelar              | XP Minimum |
|-------|--------------------|------------|
| 1     | Pembaca Pemula      | 0          |
| 2     | Penjelajah Halaman  | 100        |
| 3     | Kutu Buku           | 300        |
| 4     | Pustakawan          | 700        |
| 5     | Legenda Literasi    | 1500       |

### Daftar Badge

| Badge              | Syarat                             |
|--------------------|-------------------------------------|
| Buku Pertama       | Selesaikan 1 buku                   |
| Pembaca Aktif      | Selesaikan 5 buku                   |
| Perpustakaan Mini  | Selesaikan 10 buku                  |
| Kolektor Cerita    | Selesaikan 25 buku                  |
| Arsiparis          | Selesaikan 50 buku                  |
| Pembaca Rutin      | Streak 7 hari berturut-turut        |
| Penjaga Halaman    | Streak 30 hari berturut-turut       |
| Kutu Buku Sejati   | Baca 1000 halaman total             |
| Penjelajah Genre   | Baca buku dari 3 genre berbeda      |
| Kritikus Sastra    | Tulis 10 ulasan buku                |

---

## API Endpoints

### Auth
| Method | Path                | Keterangan          |
|--------|---------------------|---------------------|
| POST   | `/api/auth/register` | Daftar akun baru   |
| POST   | `/api/auth/login`    | Login               |
| POST   | `/api/auth/logout`   | Logout              |
| GET    | `/api/auth/me`       | Data sesi aktif    |

### Buku
| Method | Path                       | Keterangan                              |
|--------|----------------------------|-----------------------------------------|
| GET    | `/api/books?status=...`    | Daftar buku (filter opsional)           |
| POST   | `/api/books`               | Tambah buku ke rak                      |
| PATCH  | `/api/books/:id/progress`  | Update halaman saat ini                 |
| POST   | `/api/books/:id/finish`    | Tandai selesai + hitung reward          |
| DELETE | `/api/books/:id`           | Hapus buku                              |
| GET    | `/api/books/search?q=...`  | Cari buku via Open Library              |

### Profil
| Method | Path                   | Keterangan                              |
|--------|------------------------|-----------------------------------------|
| GET    | `/api/profile/me`      | Profil sendiri (login)                 |
| PATCH  | `/api/profile/me`      | Edit profil                             |
| POST   | `/api/profile/avatar`  | Upload foto profil                      |
| GET    | `/api/profile/:username` | Profil publik (tanpa login)           |

### Statistik
| Method | Path           | Keterangan                     |
|--------|----------------|--------------------------------|
| GET    | `/api/stats`   | Statistik lengkap              |
| GET    | `/api/stats/badges` | Semua badge + status      |

---

## Catatan Keamanan

- `SUPABASE_SERVICE_ROLE_KEY` **hanya ada di backend**. Tidak pernah dikirim ke browser.
- Sesi login menggunakan cookie `httpOnly; Secure; SameSite=Lax`. Tidak ada token di `localStorage`.
- RLS diaktifkan di semua tabel Supabase sebagai lapisan keamanan tambahan.
- Password di-hash dengan bcryptjs (salt rounds 12).
- Rate limit 10 request per 15 menit untuk endpoint auth (mencegah brute force).
- Input divalidasi di server sebelum menyentuh database.
