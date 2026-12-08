/** util.js — icons, formatters, escaping, modal/toast helpers shared by every view. */
const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  tasks: P('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'),
  pipeline: P('<path d="M4 7h16M7 12h10M10 17h4"/>'),
  users: P('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.5-3.4 3-5 5.5-5s5 1.6 5.5 5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.2c1.6.6 2.6 2.2 3 4.8"/>'),
  customers: P('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.5-3.4 3-5 5.5-5s5 1.6 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.3c2.6-.4 4.5 1 5 4.2"/>'),
  eye: P('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
  panel: P('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="m15.5 9.5-2.5 2.5 2.5 2.5"/>'),
  panelOpen: P('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="m13 9.5 2.5 2.5-2.5 2.5"/>'),
  menu: P('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  search: P('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'),
  gear: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  upload: P('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'),
  bars: P('<path d="M6 20V10M12 20V4M18 20v-7"/>'),
  box: P('<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
  check: P('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'),
  up: P('<path d="m6 15 6-6 6 6"/>'), down: P('<path d="m6 9 6 6 6-6"/>'),
  x: P('<path d="M6 6l12 12M18 6 6 18"/>'),
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function inr(n) {
  const a = Math.abs(n || 0), s = n < 0 ? '-' : '';
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)} L`;
  return `${s}₹${Math.round(a).toLocaleString('en-IN')}`;
}
export const num = (n, d = 0) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: d });
export const initials = (name) => {
  if (!name || name === 'all') return 'ALL';
  const w = name.replace(/[^A-Za-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] || '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() || '?';
};
export const pct = (v) => v == null ? '<span class="sub">–</span>' : `<span class="${v < 0 ? 'down' : 'up'}">${v > 0 ? '+' : ''}${v.toFixed(0)}%</span>`;
export const fmtDate = (iso) => { if (!iso) return '–'; const d = new Date(iso + 'T00:00:00'); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };

let toastT;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}

/** Simple modal: fields = [{name,label,type,value,options,required}] → resolves with values or null. */
export function formModal(title, fields, okLabel = 'Save') {
  return new Promise((resolve) => {
    const host = $('#modal-host');
    host.innerHTML = `<div class="overlay"><form class="modal"><h3>${esc(title)}</h3><div class="form">${fields.map((f) => `
      <label>${esc(f.label)}${f.type === 'textarea' ? `<textarea name="${f.name}" rows="3" ${f.required ? 'required' : ''}>${esc(f.value || '')}</textarea>`
        : f.type === 'select' ? `<select name="${f.name}">${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value == f.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`
        : `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value || '')}" ${f.required ? 'required' : ''} ${f.list ? `list="${f.list}"` : ''} autocomplete="off">`}</label>`).join('')}</div>
      <div class="actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">${esc(okLabel)}</button></div></form></div>`;
    const close = (v) => { host.innerHTML = ''; resolve(v); };
    $('[data-x]', host).onclick = () => close(null);
    $('.overlay', host).onmousedown = (e) => { if (e.target.classList.contains('overlay')) close(null); };
    $('form', host).onsubmit = (e) => { e.preventDefault(); close(Object.fromEntries(new FormData(e.target))); };
    const first = $('input,textarea,select', host); first && first.focus();
  });
}
export const confirmModal = async (msg) => !!(await formModal(msg, [], 'Confirm'));

/** Sortable table helper. cols: [{key,label,cls,render(row),val(row)}] */
export function sortRows(rows, sort, cols) {
  const col = cols.find((c) => c.key === sort.key); if (!col) return rows;
  const v = col.val || ((r) => r[col.key]);
  return rows.slice().sort((a, b) => {
    const x = v(a), y = v(b);
    const c = typeof x === 'string' ? x.localeCompare(y) : (x ?? -Infinity) - (y ?? -Infinity);
    return sort.dir === 'asc' ? c : -c;
  });
}
export function tableHTML(cols, rows, sort, attrs = (r) => '') {
  if (!rows.length) return '<div class="empty">Nothing here yet.</div>';
  return `<table><thead><tr>${cols.map((c) => `<th class="sortable ${c.cls || ''}" data-sort="${c.key}">${esc(c.label)}${sort.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
  <tbody>${rows.map((r) => `<tr class="click" ${attrs(r)}>${cols.map((c) => `<td class="${c.cls || ''}">${c.render(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
export function bindSort(root, sort, rerender) {
  $$('[data-sort]', root).forEach((th) => th.onclick = () => {
    const k = th.dataset.sort; sort.dir = sort.key === k && sort.dir === 'desc' ? 'asc' : 'desc'; sort.key = k; rerender();
  });
}
export const FLAG_LABEL = { falling: 'Falling', winback: 'Win back', crosssell: 'Cross-sell', mix: 'Product Mix', newly: 'Newly active', lost: 'Lost' };
export const flagTags = (flags, only) => Object.entries(flags).filter(([k, v]) => v && (!only || only.includes(k))).map(([k]) => `<span class="tag ${k}">${FLAG_LABEL[k]}</span>`).join('');
export const statusTag = (s) => s === 'inprogress' ? '<span class="tag inprogress">In progress</span>' : s === 'done' ? '<span class="tag done">Done</span>' : '<span class="tag">To do</span>';
