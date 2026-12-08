/**
 * configStore.js — loads / saves backend/config.json and holds the factory defaults.
 * Change DEFAULTS here to change what "Reset" restores.
 */
const storage = require('./storage');

const info = {
  revenue: 'Sum of Invoice Amount In INR over the revenue window, plus tonnes (KG/1000) and kilolitres (L/1000).',
  falling: 'Revenue in the latest 3 months is down by at least the configured % vs the 3 months before.',
  winback: 'Bought a product at least twice before, but no order for it in the configured inactive days.',
  crosssell: 'Products bought by at least the configured % of peers (same Division + Distribution Channel) that this customer has never bought.',
  mix: 'Buys more than one material group, or a secondary group (SFG- Powder, Services).',
  newly: 'First ever invoice falls within the configured number of days of the latest invoice date.',
  lost: 'Marked lost manually, or no invoice for the configured inactive days.',
  inprogress: 'Companies with at least one open follow-up step logged.',
};
const card = (k, label) => ({ visible: true, label, info: info[k] });

const DEFAULTS = {
  brandTitle: 'CRM-Sales',
  userRoleLabel: 'Salesperson in SAP',
  showMaterialGroupFilter: true,
  materialGroupFilterLabel: 'Material group',
  tabs: [
    { id: 'pipeline', label: 'Pipeline', icon: 'pipeline', visible: true, order: 0 },
    { id: 'tasks', label: 'Tasks', icon: 'tasks', visible: true, order: 1 },
    { id: 'customers', label: 'Customers', icon: 'customers', visible: true, order: 2 },
    { id: 'reviews', label: 'Reviews', icon: 'eye', visible: true, order: 3 },
  ],
  kpiCards: {
    pipeline: {
      revenue: card('revenue', 'Revenue & Volume'), falling: card('falling', 'Falling'),
      winback: card('winback', 'Win back'), crosssell: card('crosssell', 'Cross-sell'),
      inprogress: card('inprogress', 'In progress'),
    },
    customers: {
      falling: card('falling', 'Falling'), winback: card('winback', 'Win back'),
      crosssell: card('crosssell', 'Cross-sell'), mix: card('mix', 'Product Mix'),
      newly: card('newly', 'Newly active'), lost: card('lost', 'Lost'),
    },
  },
  thresholds: {
    excludeCancelledInvoices: true,
    validBillingTypes: ['F2'],
    fallingDropPercent: 30,
    winBackInactiveDays: 60,
    lostInactiveDays: 120,
    newAccountDays: 60,
    peerMinAdoptionPercent: 25,
    revenueWindowMonths: 12,
    minPeers: 3,
    secondaryGroups: ['SFG- Powder', 'Services'],
  },
  theme: { sidebarBg: '#0D0D0F', accentBlue: '#1D4ED8', badgeAmber: '#EAB308' },
};

const clone = (o) => JSON.parse(JSON.stringify(o));
function merge(base, patch) {
  if (Array.isArray(patch) || typeof patch !== 'object' || patch === null) return patch;
  const out = { ...base };
  for (const k of Object.keys(patch)) out[k] = (k in base) ? merge(base[k], patch[k]) : patch[k];
  return out;
}
let current = null; // last config loaded for this request (kept in memory so kpiEngine stays synchronous)
/** Call once per request (api.js does) before get(). */
async function load() {
  let stored = null;
  try { stored = await storage.readJSON('config'); } catch (e) { console.error('config read failed', e.message); }
  current = merge(clone(DEFAULTS), stored || {});
  return current;
}
function get() { return current || clone(DEFAULTS); }
async function save(cfg) { await storage.writeJSON('config', cfg); current = cfg; return cfg; }
async function update(patch) { await load(); return save(merge(get(), patch)); }
function reset() { return save(clone(DEFAULTS)); }

module.exports = { load, get, update, save, reset, DEFAULTS };
