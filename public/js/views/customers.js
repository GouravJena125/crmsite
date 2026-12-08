import { S, spLabel, mgLabel } from '../state.js';
import { $, $$, esc, inr, pct, fmtDate, flagTags, statusTag, sortRows, tableHTML, bindSort, num } from '../util.js';
import { cardsHTML } from '../cards.js';
import { api } from '../api.js';

const V = { card: 'falling', search: '', sort: { key: 'revenue', dir: 'desc' } };
const COLS = [
  { key: 'name', label: 'Company', render: (r) => `<b>${esc(r.name)}</b><div class="sub">${esc(r.code)} · ${esc(r.groups.join(', '))}</div>`, val: (r) => r.name },
  { key: 'flags', label: 'Signals', render: (r) => flagTags(r.flags) || '<span class="sub">–</span>', val: (r) => Object.values(r.flags).filter(Boolean).length },
  { key: 'ownership', label: 'Ownership', render: (r) => r.ownership === 'primary' ? 'Primary' : `<span class="sub">Secondary · ${esc(r.primarySalesperson)}</span>` },
  { key: 'revenue', label: 'Revenue (12m)', cls: 'r nowrap', render: (r) => inr(r.revenue) },
  { key: 'mt', label: 'MT', cls: 'r', render: (r) => num(r.mt, 1) },
  { key: 'kl', label: 'KL', cls: 'r', render: (r) => num(r.kl, 1) },
  { key: 'changePct', label: '3m vs prev', cls: 'r nowrap', render: (r) => pct(r.changePct) },
  { key: 'daysSince', label: 'Last invoice', cls: 'nowrap', render: (r) => fmtDate(r.lastInvDate) },
  { key: 'status', label: 'Status', render: (r) => statusTag(r.status) },
];
const QUICK = [['falling', 'Falling'], ['winback', 'Win back'], ['crosssell', 'Cross-sell'], ['mix', 'Product Mix'], ['newly', 'Newly active'], ['lost', 'Lost'], ['all', 'All']];

export async function render(root) {
  const oc = S.dash.ownershipCounts;
  let rows = S.dash.companies;
  if (V.card !== 'all') rows = rows.filter((c) => c.flags[V.card]);
  if (V.search) { const s = V.search.toLowerCase(); rows = rows.filter((c) => c.name.toLowerCase().includes(s) || c.code.includes(s)); }
  const own = [['all', 'All', oc.all], ['primary', 'Primary · assigned to me', oc.primary], ['secondary', 'Secondary · shared with me', oc.secondary]];

  root.innerHTML = `
    <div class="crumb">Assigned to ${esc(spLabel())}${mgLabel() ? ' · ' + esc(mgLabel()) : ''} · company list</div>
    <h1 class="title">Customers</h1>
    <div class="pills">${own.map(([k, l, n]) => `<button class="pill ${S.ownership === k ? 'on' : ''}" data-own="${k}">${l}<span class="n">${n}</span></button>`).join('')}</div>
    ${cardsHTML('customers', V.card)}
    <div class="pills" style="margin-top:22px">${QUICK.map(([k, l]) => `<button class="pill ${V.card === k ? 'on' : ''}" data-q="${k}">${l}</button>`).join('')}
      <span class="spacer"></span><input class="searchbox" id="cs" placeholder="Search ${oc.all} assigned customers" value="${esc(V.search)}"></div>
    <div class="tcard">${tableHTML(COLS, sortRows(rows, V.sort, COLS).slice(0, 300), V.sort, (r) => `data-code="${r.code}"`)}</div>
    ${rows.length > 300 ? `<div class="sub" style="margin-top:8px">Showing top 300 of ${rows.length} — use search to narrow.</div>` : ''}`;

  $$('[data-own]', root).forEach((b) => b.onclick = async () => { S.ownership = b.dataset.own; await S.hooks.refresh(); });
  $$('[data-card]', root).forEach((b) => b.onclick = () => { V.card = b.dataset.card; render(root); });
  $$('[data-q]', root).forEach((b) => b.onclick = () => { V.card = b.dataset.q; render(root); });
  const cs = $('#cs', root);
  cs.oninput = () => { V.search = cs.value; const pos = cs.selectionStart; render(root); const n = $('#cs', root); n.focus(); n.setSelectionRange(pos, pos); };
  bindSort(root, V.sort, () => render(root));
  $$('tbody tr', root).forEach((tr) => tr.onclick = () => S.hooks.openCustomer(tr.dataset.code));
}
