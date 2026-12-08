/** api.js — all REST endpoints. Business rules live in services/kpiEngine.js, not here. */
const express = require('express');
const multer = require('multer');
const parser = require('../services/excelParser');
const kpi = require('../services/kpiEngine');
const configStore = require('../services/configStore');
const store = require('../services/workflowStore');

const router = express.Router();
// Load the latest config / workflow / workbook from storage before every request
// (other serverless instances may have changed them). KPI caches reset when config or data changed.
let lastSig = '', lastWsig = '';
const memo = new Map();   // query -> JSON string; cleared whenever config, data or workflow changes
const clearAll = () => { kpi.clearCache(); memo.clear(); };
router.use(async (req, res, next) => {
  try {
    await Promise.all([configStore.load(), store.load(), parser.refresh()]);
    const sig = JSON.stringify(configStore.get()) + '|' + parser.dataVersion();
    if (sig !== lastSig) { clearAll(); lastSig = sig; }
    const wsig = JSON.stringify(store.get());
    if (wsig !== lastWsig) { memo.clear(); lastWsig = wsig; }
    next();
  } catch (e) { console.error(e); res.status(500).json({ error: e.message }); }
});
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });
const wrap = (fn) => async (req, res) => { try { await fn(req, res); } catch (e) { console.error(e); res.status(500).json({ error: e.message }); } };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toISOString().slice(0, 10);

router.get('/filters', wrap((req, res) => res.json(kpi.filters(configStore.get()))));

router.get('/dashboard', wrap((req, res) => {
  const { salesperson = 'all', materialGroup = 'all', ownership = 'all' } = req.query;
  const key = 'd|' + salesperson + '|' + materialGroup + '|' + ownership;
  let body = memo.get(key);
  if (!body) { body = JSON.stringify(kpi.dashboard(configStore.get(), store.get(), { salesperson, materialGroup, ownership })); memo.set(key, body); }
  res.type('json').send(body);
}));

router.get('/customer/:code', wrap((req, res) => {
  const d = kpi.customerDetail(configStore.get(), store.get(), req.params.code, req.query.materialGroup || 'all');
  if (!d) return res.status(404).json({ error: 'Customer not found' });
  res.json(d);
}));

router.get('/search', wrap((req, res) => res.json(kpi.search(configStore.get(), String(req.query.q || '')))));

router.get('/workflow', wrap((req, res) => res.json(store.get())));

/** POST { action, ...payload } — see switch below for every supported action */
router.post('/workflow/action', wrap(async (req, res) => {
  const { action, ...p } = req.body || {};
  const w = store.get();
  const find = (list, id) => list.find((x) => x.id === id);
  switch (action) {
    case 'task.create':
      w.tasks.push({ id: uid(), title: p.title, customerCode: p.customerCode || '', customerName: p.customerName || '', salesperson: p.salesperson || 'all', due: p.due || '', status: 'open', createdAt: new Date().toISOString() }); break;
    case 'task.update': { const t = find(w.tasks, p.id); if (t) Object.assign(t, p.patch || {}); break; }
    case 'task.delete': w.tasks = w.tasks.filter((x) => x.id !== p.id); break;
    case 'step.log': // moves the company into "In progress"
      w.steps.push({ id: uid(), customerCode: p.customerCode, customerName: p.customerName || '', text: p.text || 'Follow up', due: p.due || '', salesperson: p.salesperson || '', status: 'open', createdAt: new Date().toISOString() }); break;
    case 'step.update': { const s = find(w.steps, p.id); if (s) Object.assign(s, p.patch || {}); break; }
    case 'step.delete': w.steps = w.steps.filter((x) => x.id !== p.id); break;
    case 'review.save':
      if (p.id && find(w.reviews, p.id)) Object.assign(find(w.reviews, p.id), { text: p.text, rating: p.rating });
      else w.reviews.push({ id: uid(), customerCode: p.customerCode || '', customerName: p.customerName || '', salesperson: p.salesperson || '', rating: Number(p.rating) || 0, text: p.text || '', createdAt: new Date().toISOString() });
      break;
    case 'review.delete': w.reviews = w.reviews.filter((x) => x.id !== p.id); break;
    case 'prospect.add':
      w.prospects.push({ id: uid(), name: p.name, contact: p.contact || '', phone: p.phone || '', notes: p.notes || '', salesperson: p.salesperson || 'all', createdAt: new Date().toISOString() }); break;
    case 'prospect.delete': w.prospects = w.prospects.filter((x) => x.id !== p.id); break;
    case 'lost.mark': w.lost[p.customerCode] = { reason: p.reason || '', at: today() }; break;
    case 'lost.unmark': delete w.lost[p.customerCode]; break;
    default: return res.status(400).json({ error: 'Unknown action: ' + action });
  }
  await store.save(w);
  res.json({ ok: true, workflow: w });
}));

router.post('/upload', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded (field name: file)' });
  try { parser.parseBuffer(req.file.buffer); }
  catch (e) { return res.status(400).json({ error: 'Rejected, existing data kept: ' + e.message }); }
  const d = await parser.replace(req.file.buffer);
  clearAll();
  res.json({ ok: true, rows: d.rows.length, filters: kpi.filters(configStore.get()) });
}));

router.get('/config', wrap((req, res) => res.json(configStore.get())));
router.put('/config', wrap(async (req, res) => {
  const cfg = await configStore.update(req.body || {});
  clearAll();
  res.json(cfg);
}));

router.post('/reset', wrap(async (req, res) => {
  const cfg = await configStore.reset(); await store.reset(); clearAll();
  res.json({ ok: true, config: cfg });
}));

module.exports = router;
