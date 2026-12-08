/** drawer.js — right-side Customer Detail slide-over. */
import { S } from './state.js';
import { api } from './api.js';
import { $, $$, esc, inr, num, pct, fmtDate, flagTags, statusTag, ICONS, formModal, toast } from './util.js';
import { logStep } from './views/pipeline.js';
import { addTask } from './views/tasks.js';
import { addReview } from './views/reviews.js';

export function closeDrawer() { $('#drawer-host').innerHTML = ''; }

export async function openCustomer(code) {
  const host = $('#drawer-host');
  host.innerHTML = `<div class="drawer-wrap"><div class="drawer"><div class="loading">Loading…</div></div></div>`;
  $('.drawer-wrap', host).onmousedown = (e) => { if (e.target.classList.contains('drawer-wrap')) closeDrawer(); };
  let d;
  try { d = await api.customer(code, S.materialGroup); } catch (e) { host.querySelector('.drawer').innerHTML = `<div class="loading">${esc(e.message)}</div>`; return; }
  const max = Math.max(...d.monthly.map((m) => m.inr), 1);
  const w = d.workflow;
  $('.drawer', host).innerHTML = `
    <div class="dhead"><div><h2>${esc(d.name)}</h2><div class="sub">${esc(d.code)} · Division ${esc(d.division)} · Channel ${esc(d.channel)} · Primary: ${esc(d.primarySalesperson)}</div>
      <div style="margin-top:8px">${flagTags(d.flags)} ${statusTag(d.status)}</div></div>
      <button class="icon-btn" id="dx" style="color:#111">${ICONS.x}</button></div>
    <div class="dbody">
      <div class="row"><button class="btn primary" id="a-step">Log step</button><button class="btn" id="a-task">Add task</button><button class="btn" id="a-rev">Add review</button>
        ${w.lost ? '<button class="btn" id="a-unlost">Unmark lost</button>' : '<button class="btn danger" id="a-lost">Mark lost</button>'}</div>
      <h4>Summary${S.materialGroup !== 'all' ? ' · ' + esc(S.materialGroup) : ''}</h4>
      <div class="stats">
        <div class="stat"><span>Total billed</span><b>${esc(d.totals.formatted)}</b></div>
        <div class="stat"><span>Invoice lines</span><b>${num(d.totals.lines)}</b></div>
        <div class="stat"><span>Last invoice</span><b>${fmtDate(d.totals.lastInvDate)}</b></div>
        <div class="stat"><span>Last 3 months</span><b>${inr(d.totals.rev3)}</b></div>
        <div class="stat"><span>Prev 3 months</span><b>${inr(d.totals.prev3)}</b></div>
        <div class="stat"><span>Change</span><b>${pct(d.totals.changePct)}</b></div></div>
      ${d.salespersons.length > 1 ? `<div class="sub" style="margin-top:8px">Billed by: ${d.salespersons.map((s, i) => `${esc(s.name)} (${inr(s.inr)}${i === 0 ? ', primary' : ''})`).join(' · ')}</div>` : ''}
      ${w.lost ? `<div class="sub" style="margin-top:8px"><b>Marked lost</b> on ${fmtDate(w.lost.at)}${w.lost.reason ? ' — ' + esc(w.lost.reason) : ''}</div>` : ''}
      <h4>Monthly revenue (last 12 months)</h4>
      <div class="bars">${d.monthly.map((m) => `<div title="${m.month}: ${inr(m.inr)} · ${num(m.mt, 2)} MT · ${num(m.kl, 2)} KL"><i style="height:${(m.inr / max) * 80}px"></i>${m.month.slice(5)}</div>`).join('')}</div>
      <table class="mini"><thead><tr><th>Month</th><th class="r">Revenue</th><th class="r">MT</th><th class="r">KL</th></tr></thead><tbody>${d.monthly.slice().reverse().filter((m) => m.lines).map((m) => `<tr><td>${m.month}</td><td class="r">${inr(m.inr)}</td><td class="r">${num(m.mt, 2)}</td><td class="r">${num(m.kl, 2)}</td></tr>`).join('')}</tbody></table>
      <h4>Top materials</h4>
      <table class="mini"><thead><tr><th>Material</th><th class="r">Orders</th><th class="r">Revenue</th><th>Last</th></tr></thead><tbody>${d.topMaterials.map((m) => `<tr><td>${esc(m.desc)}<div class="sub">${esc(m.group)}</div></td><td class="r">${m.orders}</td><td class="r">${inr(m.inr)}</td><td>${fmtDate(m.lastDate)}</td></tr>`).join('')}</tbody></table>
      <h4>Stopped products · win-back targets (${d.stoppedProducts.length})</h4>
      ${d.stoppedProducts.length ? `<table class="mini"><thead><tr><th>Material</th><th class="r">Past orders</th><th>Last bought</th><th class="r">Days</th></tr></thead><tbody>${d.stoppedProducts.map((s) => `<tr><td>${esc(s.desc)}</td><td class="r">${s.orders}</td><td>${fmtDate(s.lastInvDate)}</td><td class="r">${s.daysSince}</td></tr>`).join('')}</tbody></table>` : '<div class="sub">None.</div>'}
      <h4>Cross-sell recommendations (${d.crossSell.length})</h4>
      ${d.crossSell.length ? `<table class="mini"><thead><tr><th>Product</th><th>Group</th><th class="r">Peers buying</th></tr></thead><tbody>${d.crossSell.map((s) => `<tr><td>${esc(s.desc)}</td><td>${esc(s.group)}</td><td class="r">${s.adoptionPct}% (${s.peers}/${s.peerCount})</td></tr>`).join('')}</tbody></table>` : '<div class="sub">No product gaps vs peers at the current threshold.</div>'}
      <h4>Follow-ups, tasks & notes</h4>
      ${[...w.steps.map((s) => `<div class="list-item"><div><div class="tt">${esc(s.text)}</div><div class="sub">Step · ${s.status}${s.due ? ' · due ' + fmtDate(s.due) : ''}</div></div>${s.status === 'open' ? `<button class="btn sm" data-sd="${s.id}">Done</button>` : ''}</div>`),
         ...w.tasks.map((s) => `<div class="list-item"><div><div class="tt">${esc(s.title)}</div><div class="sub">Task · ${s.status}</div></div></div>`),
         ...w.reviews.map((s) => `<div class="list-item"><div><div class="tt">${'★'.repeat(s.rating)} ${esc(s.text)}</div><div class="sub">Review · ${fmtDate(s.createdAt.slice(0, 10))}</div></div></div>`)].join('') || '<div class="sub">Nothing logged yet.</div>'}
      <h4>Billing history (latest ${d.history.length})</h4>
      <div style="overflow-x:auto"><table class="mini"><thead><tr><th>Date</th><th>Invoice</th><th>Material</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${d.history.map((h) => `<tr><td class="nowrap">${fmtDate(h.invDate)}</td><td>${esc(h.invNo)}</td><td>${esc(h.material)}</td><td class="r nowrap">${num(h.qty, 2)} ${esc(h.uom)}</td><td class="r">${num(h.rate, 2)}</td><td class="r">${inr(h.amount)}</td></tr>`).join('')}</tbody></table></div>
    </div>`;
  const after = async () => { await S.hooks.refresh(); openCustomer(code); };
  $('#dx', host).onclick = closeDrawer;
  $('#a-step', host).onclick = async () => { await logStep(code, d.name); openCustomer(code); };
  $('#a-task', host).onclick = async () => { await addTask(code, d.name); openCustomer(code); };
  $('#a-rev', host).onclick = async () => { await addReview(code, d.name); openCustomer(code); };
  const lost = $('#a-lost', host), un = $('#a-unlost', host);
  if (lost) lost.onclick = async () => { const v = await formModal('Mark as lost', [{ name: 'reason', label: 'Reason' }]); if (!v) return; await api.action('lost.mark', { customerCode: code, reason: v.reason }); toast('Marked lost'); after(); };
  if (un) un.onclick = async () => { await api.action('lost.unmark', { customerCode: code }); toast('Restored'); after(); };
  $$('[data-sd]', host).forEach((b) => b.onclick = async () => { await api.action('step.update', { id: b.dataset.sd, patch: { status: 'done' } }); after(); });
}
