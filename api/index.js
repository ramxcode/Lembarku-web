// api/index.js
// Entry point Express untuk Vercel Serverless Function
// Diekspor sebagai module.exports (tidak ada app.listen di production)

const express      = require('express');
const helmet       = require('helmet');
const cors         = require('cors');
const cookieParser = require('cookie-parser');
const errorHandler = require('../src/middleware/errorHandler');

// Import routes
const authRoutes    = require('../src/routes/auth');
const booksRoutes   = require('../src/routes/books');
const profileRoutes = require('../src/routes/profile');
const statsRoutes   = require('../src/routes/stats');

const app = express();

// ============================================================
// Security middleware
// ============================================================
app.use(helmet({
  contentSecurityPolicy: false, // SPA perlu ini lebih fleksibel; atur di Vercel headers
  crossOriginEmbedderPolicy: false,
}));

// CORS: izinkan hanya origin yang sama (SPA di-serve dari domain sama)
const allowedOrigins = [
  'http://localhost:3000',
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  process.env.PRODUCTION_URL || null,
].filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    // Izinkan tanpa origin (server-to-server, curl) dan origin yang terdaftar
    if (!origin || allowedOrigins.includes(origin)) {
      cb(null, true);
    } else {
      cb(new Error('CORS: Origin tidak diizinkan'));
    }
  },
  credentials: true, // penting agar cookie dikirim
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ============================================================
// Body parsing
// ============================================================
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// ============================================================
// Route
// ============================================================
app.use('/api/auth',    authRoutes);
app.use('/api/books',   booksRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/stats',   statsRoutes);
app.use('/api/badges',  statsRoutes); // /api/badges diarahkan ke stats router

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// 404 untuk route /api yang tidak ada
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan' });
});

// ============================================================
// Error handler (harus di paling bawah)
// ============================================================
app.use(errorHandler);

// Ekspor app untuk Vercel Serverless Function
module.exports = app;
