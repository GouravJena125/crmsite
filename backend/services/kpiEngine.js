/**
 * kpiEngine.js — every business formula lives here. Pure functions + a small cache.
 * All thresholds come from backend/config.json (cfg.thresholds), edit them from the Customize drawer.
 *
 * Pipeline order (see getContext / getView):
 *   1. validRows()      cancelled-invoice + billing-type filter
 *   2. material group   filter (unless "all")
 *   3. ownership        Primary/Secondary per customer, computed on the material-group-filtered data
 *   4. salesperson      filter (unless "all")
 *   5. aggregate()      per-customer totals + flags (falling, winBack, crossSell, mix, newly, lost)
 *
 * "Today" for every rule is the latest Inv Date in the data (asOfDay), not the system clock.
 */
const parser = require('./excelParser');

const MAX_LIST = 5;            // max cross-sell recommendations shown per customer
const cache = new Map();
const clearCache = () => cache.clear();

/* ───────────── helpers ───────────── */
const dayOf = (y, m, d) => Math.floor(Date.UTC(y, m, d) / 86400000);
/** day number minus N calendar months */
function addMonths(day, n) {
  const dt = new Date(day * 86400000);
  return dayOf(dt.getUTCFullYear(), dt.getUTCMonth() + n, dt.getUTCDate());
}
const monthKey = (day) => new Date(day * 86400000).toISOString().slice(0, 7);

/** ₹ formatting: Cr / Lakhs / plain */
function formatInr(n) {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e7) return `${s}₹ ${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${s}₹ ${(a / 1e5).toFixed(2)} L`;
  return `${s}₹ ${Math.round(a).toLocaleString('en-IN')}`;
}

/* ───────────── step 1: pre-filter ───────────── */
function validRows(rows, cfg) {
  const t = cfg.thresholds;
  return rows.filter((r) =>
    (!t.excludeCancelledInvoices || r.cancelled === 0) &&
    (!t.validBillingTypes.length || t.validBillingTypes.includes(r.billingType)));
}
const byGroup = (rows, mg) => (!mg || mg === 'all' ? rows : rows.filter((r) => r.materialGroup === mg));
const bySales = (rows, sp) => (!sp || sp === 'all' ? rows : rows.filter((r) => r.salesPerson === sp));

/* ───────────── dataset-level context (cached) ───────────── */
function getValid(cfg) {
  const key = 'valid';
  if (!cache.has(key)) {
    const rows = validRows(parser.getRows(), cfg);
    let max = -Infinity; const first = new Map();
    for (const r of rows) {
      if (r.invDay > max) max = r.invDay;
      const f = first.get(r.customerCode);
      if (f == null || r.invDay < f) first.set(r.customerCode, r.invDay);
    }
    cache.set(key, { rows, asOfDay: max, firstDay: first });
  }
  return cache.get(key);
}

/** Context for one material group: rows, primary/secondary ownership, peer adoption index. */
function getContext(cfg, mg) {
  const key = 'ctx|' + mg;
  if (cache.has(key)) return cache.get(key);
  const valid = getValid(cfg);
  const rows = byGroup(valid.rows, mg);

  // Ownership: highest Invoice Amount per customer = Primary
  const spRev = new Map(); // code -> Map(sp -> rev)
  const domKey = new Map(); // code -> Map("div|ch" -> rev)
  for (const r of rows) {
    let m = spRev.get(r.customerCode); if (!m) spRev.set(r.customerCode, (m = new Map()));
    m.set(r.salesPerson, (m.get(r.salesPerson) || 0) + r.amount);
    let d = domKey.get(r.customerCode); if (!d) domKey.set(r.customerCode, (d = new Map()));
    const k = r.division + '|' + r.distChannel;
    d.set(k, (d.get(k) || 0) + r.amount);
  }
  const primary = new Map(), segment = new Map();
  for (const [code, m] of spRev) primary.set(code, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  for (const [code, m] of domKey) segment.set(code, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);

  // Peer index: segment -> { customers:Set, products: Map(desc -> {buyers:Set, group}) }
  const peers = new Map();
  for (const r of rows) {
    const seg = segment.get(r.customerCode);
    let p = peers.get(seg); if (!p) peers.set(seg, (p = { customers: new Set(), products: new Map() }));
    p.customers.add(r.customerCode);
    if (!r.materialDesc) continue;
    let pr = p.products.get(r.materialDesc);
    if (!pr) p.products.set(r.materialDesc, (pr = { buyers: new Set(), group: r.materialGroup }));
    pr.buyers.add(r.customerCode);
  }
  const ctx = { rows, asOfDay: valid.asOfDay, firstDay: valid.firstDay, spRev, primary, segment, peers };
  cache.set(key, ctx);
  return ctx;
}

/* ───────────── per-customer aggregation ───────────── */
function aggregate(rows, ctx, cfg, workflow) {
  const t = cfg.thresholds, asOf = ctx.asOfDay;
  const r3 = addMonths(asOf, -3), r6 = addMonths(asOf, -6), rW = addMonths(asOf, -t.revenueWindowMonths);
  const map = new Map();
  for (const r of rows) {
    let c = map.get(r.customerCode);
    if (!c) map.set(r.customerCode, (c = {
      code: r.customerCode, name: r.customerName, rev: 0, revWindow: 0, mtWindow: 0, klWindow: 0, rev3: 0, prev3: 0,
      lastDay: 0, products: new Map(), groups: new Map(), lines: 0,
    }));
    c.lines++; c.rev += r.amount;
    if (r.invDay > c.lastDay) c.lastDay = r.invDay;
    if (r.invDay > rW) { c.revWindow += r.amount; c.mtWindow += r.mt; c.klWindow += r.kl; }
    if (r.invDay > r3) c.rev3 += r.amount; else if (r.invDay > r6) c.prev3 += r.amount;
    c.groups.set(r.materialGroup, (c.groups.get(r.materialGroup) || 0) + r.amount);
    if (r.materialDesc) {
      let p = c.products.get(r.materialDesc);
      if (!p) c.products.set(r.materialDesc, (p = { desc: r.materialDesc, group: r.materialGroup, bills: new Set(), lastDay: 0, rev: 0, qty: 0, uom: r.uom }));
      p.bills.add(r.billNo || r.invNo || String(r.invDay)); p.rev += r.amount; p.qty += r.qty;
      if (r.invDay > p.lastDay) p.lastDay = r.invDay;
    }
  }
  const steps = workflow.steps, prospects = workflow.prospects;
  const stepsBy = new Map();
  for (const s of steps) { (stepsBy.get(s.customerCode) || stepsBy.set(s.customerCode, []).get(s.customerCode)).push(s); }

  for (const c of map.values()) {
    c.daysSince = asOf - c.lastDay;
    c.changePct = c.prev3 > 0 ? ((c.rev3 - c.prev3) / c.prev3) * 100 : null;
    c.falling = c.prev3 > 0 && c.changePct <= -t.fallingDropPercent;
    c.stopped = [];
    for (const p of c.products.values()) {
      const since = asOf - p.lastDay;
      if (p.bills.size >= 2 && since >= t.winBackInactiveDays)
        c.stopped.push({ desc: p.desc, group: p.group, orders: p.bills.size, lastInvDay: p.lastDay, daysSince: since, revenue: p.rev });
    }
    c.stopped.sort((a, b) => b.revenue - a.revenue);
    c.winback = c.stopped.length > 0;
    c.crossRecs = crossSellFor(c, ctx, cfg);
    c.crosssell = c.crossRecs.length > 0;
    c.mix = c.groups.size > 1 || [...c.groups.keys()].some((g) => t.secondaryGroups.includes(g));
    const first = ctx.firstDay.get(c.code);
    c.firstDay = first;
    c.newly = first != null && asOf - first <= t.newAccountDays;
    c.lostManual = !!workflow.lost[c.code];
    c.lost = c.lostManual || c.daysSince >= t.lostInactiveDays;
    const st = stepsBy.get(c.code) || [];
    c.status = !st.length ? 'todo' : st.some((s) => s.status === 'open') ? 'inprogress' : 'done';
    c.openSteps = st.filter((s) => s.status === 'open').length;
  }
  return map;
}

/** Cross-sell: products ≥ peerMinAdoptionPercent of same Division+Channel peers buy that this customer never did. */
function crossSellFor(c, ctx, cfg) {
  const t = cfg.thresholds, seg = ctx.segment.get(c.code), p = ctx.peers.get(seg);
  if (!p) return [];
  const others = p.customers.size - 1;
  if (others < t.minPeers) return [];
  const out = [];
  for (const [desc, pr] of p.products) {
    if (c.products && c.products.has(desc)) continue;
    const pct = (pr.buyers.size / others) * 100;
    if (pct >= t.peerMinAdoptionPercent) out.push({ desc, group: pr.group, peers: pr.buyers.size, peerCount: others, adoptionPct: Math.round(pct) });
  }
  return out.sort((a, b) => b.adoptionPct - a.adoptionPct).slice(0, MAX_LIST);
}

const r2 = (n) => Math.round(n * 100) / 100;   // keep payloads compact

/* ───────────── dashboard ───────────── */
function dashboard(cfg, workflow, { salesperson = 'all', materialGroup = 'all', ownership = 'all' }) {
  const ctx = getContext(cfg, materialGroup);
  const rows = bySales(ctx.rows, salesperson);
  const custs = aggregate(rows, ctx, cfg, workflow);

  const companies = [];
  const counts = { all: 0, primary: 0, secondary: 0 };
  for (const c of custs.values()) {
    const prim = ctx.primary.get(c.code);
    const own = salesperson === 'all' || prim === salesperson ? 'primary' : 'secondary';
    counts.all++; counts[own]++;
    if (ownership !== 'all' && ownership !== own) continue;
    companies.push({
      code: c.code, name: c.name, ownership: own, primarySalesperson: prim,
      revenue: r2(c.revWindow), totalRevenue: r2(c.rev), mt: r2(c.mtWindow), kl: r2(c.klWindow),
      rev3: r2(c.rev3), prev3: r2(c.prev3), changePct: c.changePct == null ? c.changePct : r2(c.changePct),
      lastInvDate: parser.dayToISO(c.lastDay), daysSince: c.daysSince,
      groups: [...c.groups.keys()],
      flags: { falling: c.falling, winback: c.winback, crosssell: c.crosssell, mix: c.mix, newly: c.newly, lost: c.lost },
      stoppedCount: c.stopped.length, crossCount: c.crossRecs.length,
      topStopped: c.stopped[0] ? c.stopped[0].desc : '', topCross: c.crossRecs[0] ? c.crossRecs[0].desc : '',
      status: c.status, openSteps: c.openSteps, lostManual: c.lostManual,
    });
  }
  companies.sort((a, b) => b.revenue - a.revenue);

  const n = (f) => companies.filter((c) => c.flags[f]).length;
  const rev = companies.reduce((s, c) => s + c.revenue, 0);
  const mt = companies.reduce((s, c) => s + c.mt, 0), kl = companies.reduce((s, c) => s + c.kl, 0);
  const orderers = companies.filter((c) => c.revenue > 0).length;
  const prospects = workflow.prospects.filter((p) => salesperson === 'all' || p.salesperson === salesperson);
  const tasks = workflow.tasks.filter((x) => salesperson === 'all' || x.salesperson === salesperson);
  const inprog = companies.filter((c) => c.status === 'inprogress').length;

  return {
    meta: {
      asOf: parser.dayToISO(ctx.asOfDay), salesperson, materialGroup, ownership,
      rowCount: rows.length, windowMonths: cfg.thresholds.revenueWindowMonths,
    },
    ownershipCounts: counts,
    kpis: {
      revenue: { inr: rev, formatted: formatInr(rev), mt: +mt.toFixed(3), kl: +kl.toFixed(3), customers: orderers },
      falling: n('falling'), winback: n('winback'), crosssell: n('crosssell'), mix: n('mix'),
      newly: n('newly') + prospects.length, lost: n('lost'), inprogress: inprog,
    },
    badges: {
      tasks: tasks.filter((x) => x.status !== 'done').length,
      pipeline: inprog,
      'new-accounts': prospects.length + n('newly'),
      customers: 0, reviews: 0,
    },
    companies,
  };
}

/* ───────────── single customer (drawer) ───────────── */
function customerDetail(cfg, workflow, code, materialGroup = 'all') {
  const ctx = getContext(cfg, materialGroup);
  const rows = ctx.rows.filter((r) => r.customerCode === code);
  if (!rows.length) return null;
  const custs = aggregate(rows, ctx, cfg, workflow);
  const c = custs.get(code);
  const asOf = ctx.asOfDay;

  const months = new Map();
  for (let i = 11; i >= 0; i--) months.set(monthKey(addMonths(asOf, -i)), { month: monthKey(addMonths(asOf, -i)), inr: 0, mt: 0, kl: 0, qty: 0, lines: 0 });
  const mats = new Map();
  for (const r of rows) {
    const m = months.get(r.invDate.slice(0, 7));
    if (m) { m.inr += r.amount; m.mt += r.mt; m.kl += r.kl; m.qty += r.qty; m.lines++; }
    if (r.materialDesc) {
      let p = mats.get(r.materialDesc);
      if (!p) mats.set(r.materialDesc, (p = { desc: r.materialDesc, group: r.materialGroup, inr: 0, qty: 0, uom: r.uom, bills: new Set(), lastDate: '' }));
      p.inr += r.amount; p.qty += r.qty; p.bills.add(r.billNo || r.invNo);
      if (r.invDate > p.lastDate) p.lastDate = r.invDate;
    }
  }
  const sps = [...(ctx.spRev.get(code) || new Map()).entries()].sort((a, b) => b[1] - a[1]);
  const history = rows.slice().sort((a, b) => b.invDay - a.invDay).slice(0, 300).map((r) => ({
    invDate: r.invDate, invNo: r.invNo, billNo: r.billNo, material: r.materialDesc, group: r.materialGroup,
    qty: r.qty, uom: r.uom, rate: r.rateInr, discount: r.discount, taxable: r.taxable, amount: r.amount,
    salesPerson: r.salesPerson, plant: r.plant, shipTo: r.shipToName,
  }));
  return {
    code, name: c.name, primarySalesperson: ctx.primary.get(code), salespersons: sps.map(([name, inr]) => ({ name, inr })),
    division: (ctx.segment.get(code) || '|').split('|')[0], channel: (ctx.segment.get(code) || '|').split('|')[1],
    totals: { inr: c.rev, formatted: formatInr(c.rev), lines: c.lines, firstInvDate: parser.dayToISO(c.firstDay), lastInvDate: parser.dayToISO(c.lastDay), daysSince: c.daysSince, rev3: c.rev3, prev3: c.prev3, changePct: c.changePct },
    flags: { falling: c.falling, winback: c.winback, crosssell: c.crosssell, mix: c.mix, newly: c.newly, lost: c.lost },
    status: c.status,
    groups: [...c.groups.entries()].map(([name, inr]) => ({ name, inr })).sort((a, b) => b.inr - a.inr),
    monthly: [...months.values()],
    topMaterials: [...mats.values()].map((p) => ({ ...p, orders: p.bills.size, bills: undefined })).sort((a, b) => b.inr - a.inr).slice(0, 10),
    stoppedProducts: c.stopped.map((s) => ({ ...s, lastInvDate: parser.dayToISO(s.lastInvDay) })),
    crossSell: c.crossRecs,
    history,
    workflow: {
      steps: workflow.steps.filter((s) => s.customerCode === code),
      reviews: workflow.reviews.filter((s) => s.customerCode === code),
      tasks: workflow.tasks.filter((s) => s.customerCode === code),
      lost: workflow.lost[code] || null,
    },
  };
}

/** Quick-search across every valid customer (all salespersons). */
function search(cfg, q, limit = 8) {
  const valid = getValid(cfg);
  if (!cache.has('names')) {
    const m = new Map();
    for (const r of valid.rows) if (!m.has(r.customerCode)) m.set(r.customerCode, r.customerName);
    cache.set('names', [...m.entries()].map(([code, name]) => ({ code, name })));
  }
  const s = q.toLowerCase();
  return cache.get('names').filter((c) => c.name.toLowerCase().includes(s) || c.code.includes(s)).slice(0, limit);
}

/* ───────────── filter lists ───────────── */
function filters(cfg) {
  const valid = getValid(cfg);
  const spC = new Map(), mgs = new Map();
  for (const r of valid.rows) {
    let s = spC.get(r.salesPerson); if (!s) spC.set(r.salesPerson, (s = new Set())); s.add(r.customerCode);
    mgs.set(r.materialGroup, (mgs.get(r.materialGroup) || 0) + 1);
  }
  const all = new Set(valid.rows.map((r) => r.customerCode));
  const salespersons = [...spC.entries()].map(([name, set]) => ({ value: name, label: name, customers: set.size })).sort((a, b) => b.customers - a.customers);
  return {
    salespersons: [{ value: 'all', label: 'All Salespersons', customers: all.size }, ...salespersons],
    materialGroups: [{ value: 'all', label: 'All groups' }, ...[...mgs.keys()].sort().map((g) => ({ value: g, label: g, rows: mgs.get(g) }))],
    defaultSalesperson: salespersons.length ? salespersons[0].value : 'all',
    asOf: parser.dayToISO(valid.asOfDay),
  };
}

module.exports = { dashboard, customerDetail, search, filters, clearCache, formatInr, validRows };
