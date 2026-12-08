/** Root entrypoint: Vercel auto-detects this Express app; locally `npm start` runs it. */
const app = require('./backend/server');

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  const server = app.listen(PORT, () => console.log(`SAP CRM running → http://localhost:${PORT}`));
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Stop the other process or run with PORT=<other>.`);
    } else {
      console.error(err);
    }
    process.exit(1);
  });
}

module.exports = app;
