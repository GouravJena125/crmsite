import { S } from '../state.js';
import { api } from '../api.js';
import { $, $$, esc, fmtDate, formModal, toast } from '../util.js';

export async function addReview(code = '', name = '') {
  const comp = S.dash.companies;
  const fields = [];
  if (!code) fields.push({ name: 'company', label: 'Company (type name or code)', required: true, list: 'cl' });
  fields.push({ name: 'rating', label: 'Rating', type: 'select', value: 3, options: [1, 2, 3, 4, 5].map((n) => ({ value: n, label: '★'.repeat(n) + '☆'.repeat(5 - n) })) },
    { name: 'text', label: 'Note / review', type: 'textarea', required: true });
  const dl = !code ? `<datalist id="cl">${comp.slice(0, 500).map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist>` : '';
  document.body.insertAdjacentHTML('beforeend', dl);
  const v = await formModal('Add review / note' + (name ? ' · ' + name : ''), fields);
  document.getElementById('cl')?.remove();
  if (!v) return;
  if (!code) { const c = comp.find((x) => x.name === v.company || x.code === v.company); code = c?.code || ''; name = c?.name || v.company; }
  await api.action('review.save', { customerCode: code, customerName: name, rating: v.rating, text: v.text, salesperson: S.salesperson });
  toast('Review saved'); await S.hooks.refresh();
}

export async function render(root) {
  const w = await api.workflow();
  const list = w.reviews.filter((r) => S.salesperson === 'all' || r.salesperson === S.salesperson).reverse();
  root.innerHTML = `
    <div class="crumb">${esc(S.salesperson === 'all' ? 'All Salespersons' : S.salesperson)} · ${list.length} reviews</div>
    <h1 class="title">Reviews</h1>
    <div class="pills"><span class="spacer"></span><button class="btn primary" id="add">+ Add review</button></div>
    <div class="tcard">${list.length ? list.map((r) => `<div class="list-item"><div>
      <div class="tt"><a href="#" data-cust="${r.customerCode}"><b>${esc(r.customerName || 'General')}</b></a> <span style="color:#EAB308">${'★'.repeat(r.rating)}</span><span style="color:#D1D5DB">${'★'.repeat(5 - r.rating)}</span></div>
      <div>${esc(r.text)}</div><div class="sub">${fmtDate(r.createdAt.slice(0, 10))}</div></div>
      <button class="btn sm danger" data-del="${r.id}">Delete</button></div>`).join('') : '<div class="empty">No reviews yet.</div>'}</div>`;
  $('#add', root).onclick = () => addReview();
  $$('[data-del]', root).forEach((b) => b.onclick = async () => { await api.action('review.delete', { id: b.dataset.del }); await S.hooks.refresh(); });
  $$('[data-cust]', root).forEach((a) => a.onclick = (e) => { e.preventDefault(); a.dataset.cust && S.hooks.openCustomer(a.dataset.cust); });
}
