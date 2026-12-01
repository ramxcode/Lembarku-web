// server.js
// Server lokal untuk development (jalankan dengan: node server.js atau npm run dev)
// File ini TIDAK dipakai di Vercel production

require('dotenv').config();

const path   = require('path');
const express = require('express');
const app     = require('./api/index');
const port    = process.env.PORT || 3000;

// Layani file statis dari /public saat development lokal
// Di Vercel production, file statis dilayani langsung oleh Vercel CDN
app.use(express.static(path.join(__dirname, 'public')));

// Fallback: semua route non-API kembalikan index.html (SPA)
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

app.listen(port, () => {
  console.log(`\nLembarKu berjalan di http://localhost:${port}`);
  console.log('Mode:', process.env.NODE_ENV || 'development');
  console.log('Tekan Ctrl+C untuk berhenti\n');
});
