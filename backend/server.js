/** server.js — Express app: serves public/ and mounts /api/*. Exported for Vercel (see /index.js). */
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
require('./services/auth').install(app, express);   // no-op unless APP_PASSWORD is set
app.use(express.json({ limit: '2mb' }));
app.use('/api', require('./routes/api'));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Local run only (`npm start`); on Vercel the exported app is the handler.
if (require.main === module && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`SAP CRM running → http://localhost:${PORT}`));
}

module.exports = app;
