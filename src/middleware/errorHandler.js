// src/middleware/errorHandler.js
// Handler error terpusat untuk semua route Express

function errorHandler(err, req, res, next) {
  // Log error di server (tidak dikirim ke client)
  console.error(`[ERROR] ${req.method} ${req.path}:`, err.message);

  // Jangan bocorkan stack trace ke production
  const isDev = process.env.NODE_ENV === 'development';

  const status  = err.status || err.statusCode || 500;
  const message = err.message || 'Terjadi kesalahan di server.';

  res.status(status).json({
    error:   message,
    ...(isDev && { stack: err.stack }),
  });
}

module.exports = errorHandler;
