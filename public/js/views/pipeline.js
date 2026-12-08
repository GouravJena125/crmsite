import { S, spLabel, mgLabel } from '../state.js';
import { api } from '../api.js';
import { $, $$, esc, inr, pct, fmtDate, flagTags, statusTag, sortRows, tableHTML, bindSort, formModal, toast } from '../util.js';
import { cardsHTML } from '../cards.js';

const V = { card: 'revenue', status: 'all', sort: { key: 'revenue', dir: 'desc' } };
const COLS = [
  { key: 'name', label: 'Company', render: (r) => `<b>${esc(r.name)}</b><div class="sub">${esc(r.code)}</div>`, val: (r) => r.name },
  { key: 'why', label: 'Why it is due', render: (r) => flagTags(r.flags, ['falling', 'winback', 'crosssell', 'newly']) || '<span class="sub">–</span>', val: (r) => Object.values(r.flags).filter(Boolean).length },
  { key: 'revenue', label: 'Revenue (12m)', cls: 'r nowrap', render: (r) => inr(r.revenue) },
  { key: 'changePct', label: '3m vs prev 3m', cls: 'r nowrap', render: (r) => pct(r.changePct) },
  { key: 'daysSince', label: 'Last invoice', cls: 'nowrap', render: (r) => `${fmtDate(r.lastInvDate)}<div class="sub">${r.daysSince}d ago</div>` },
  { key: 'status', label: 'Status', render: (r) => statusTag(r.status) },
  { key: 'act', label: '', cls: 'r', render: (r) => `<button class="btn sm" data-log="${r.code}">Log step</button>`, val: () => 0 },
];
const FILTER = { falling: 'falling', winback: 'winback', crosssell: 'crosssell' };

export function render(root) {
  const d = S.dash;
  let rows = d.companies.filter((c) => c.flags.falling || c.flags.winback || c.flags.crosssell || c.status !== 'todo');
  if (FILTER[V.card]) rows = rows.filter((c) => c.flags[FILTER[V.card]]);
  if (V.card === 'inprogress') rows = rows.filter((c) => c.status === 'inprogress');
  if (V.status !== 'all') rows = rows.filter((c) => c.status === V.status);
  const tabs = [['all', 'All'], ['inprogress', 'In progress'], ['done', 'Done']];

  root.innerHTML = `
    <div class="crumb">${esc([spLabel(), mgLabel(), `${d.ownershipCounts.all} assigned companies`].filter(Boolean).join(' · '))}</div>
    <h1 class="title">Pipeline</h1>
    ${cardsHTML('pipeline', V.card)}
    <h2 class="sec">Due now <small>${rows.length} companies · data as of ${fmtDate(d.meta.asOf)}</small></h2>
    <div class="pills">${tabs.map(([k, l]) => `<button class="pill ${V.status === k ? 'on' : ''}" data-st="${k}">${l}</button>`).join('')}</div>
    <div class="tcard">${tableHTML(COLS, sortRows(rows, V.sort, COLS).slice(0, 200), V.sort, (r) => `data-code="${r.code}"`)}</div>`;

  $$('[data-card]', root).forEach((b) => b.onclick = () => { V.card = V.card === b.dataset.card ? 'revenue' : b.dataset.card; render(root); });
  $$('[data-st]', root).forEach((b) => b.onclick = () => { V.status = b.dataset.st; render(root); });
  bindSort(root, V.sort, () => render(root));
  $$('tbody tr', root).forEach((tr) => tr.onclick = (e) => {
    const log = e.target.closest('[data-log]');
    if (log) return logStep(log.dataset.log);
    S.hooks.openCustomer(tr.dataset.code);
  });
}

export async function logStep(code, name) {
  name = name || S.dash.companies.find((c) => c.code === code)?.name || code;
  const v = await formModal(`Log step · ${name}`, [
    { name: 'text', label: 'What did you do / what is next?', type: 'textarea', required: true },
    { name: 'due', label: 'Next follow-up date', type: 'date' }]);
  if (!v) return;
  await api.action('step.log', { customerCode: code, customerName: name, text: v.text, due: v.due, salesperson: S.salesperson });
  toast('Step logged — company moved to In progress');
  await S.hooks.refresh();
}
