// server.js
// Server lokal untuk development (jalankan dengan: node server.js atau npm run dev)
// File ini TIDAK dipakai di Vercel production

require('dotenv').config();

const app  = require('./api/index');
const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`\nBukuKu server berjalan di http://localhost:${port}`);
  console.log('Mode:', process.env.NODE_ENV || 'development');
  console.log('Tekan Ctrl+C untuk berhenti\n');
});
