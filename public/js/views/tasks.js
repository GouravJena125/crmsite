import { S } from '../state.js';
import { api } from '../api.js';
import { $, $$, esc, fmtDate, formModal, toast } from '../util.js';

let tab = 'open';
export async function render(root) {
  const w = await api.workflow();
  const mine = w.tasks.filter((t) => S.salesperson === 'all' || t.salesperson === S.salesperson);
  const steps = w.steps.filter((s) => s.status === 'open' && (S.salesperson === 'all' || s.salesperson === S.salesperson));
  const list = mine.filter((t) => (tab === 'open' ? t.status !== 'done' : t.status === 'done'));
  const today = new Date().toISOString().slice(0, 10);
  root.innerHTML = `
    <div class="crumb">${esc(S.salesperson === 'all' ? 'All Salespersons' : S.salesperson)} · ${mine.filter((t) => t.status !== 'done').length} open</div>
    <h1 class="title">Tasks</h1>
    <div class="pills"><button class="pill ${tab === 'open' ? 'on' : ''}" data-tab="open">Open</button><button class="pill ${tab === 'done' ? 'on' : ''}" data-tab="done">Done</button><span class="spacer"></span><button class="btn primary" id="add">+ New task</button></div>
    <div class="tcard">${list.length ? list.map((t) => `<div class="list-item ${t.status === 'done' ? 'done' : ''}">
      <div class="row" style="flex-wrap:nowrap"><input type="checkbox" data-done="${t.id}" ${t.status === 'done' ? 'checked' : ''}>
      <div><div class="tt">${esc(t.title)}</div><div class="sub">${t.customerName ? esc(t.customerName) + ' · ' : ''}${t.due ? 'Due ' + fmtDate(t.due) : 'No due date'}${t.due && t.due < today && t.status !== 'done' ? ' <b class="down">overdue</b>' : ''}</div></div></div>
      <button class="btn sm danger" data-del="${t.id}">Delete</button></div>`).join('') : '<div class="empty">No tasks.</div>'}</div>
    ${tab === 'open' ? `<h2 class="sec">Follow-up steps <small>logged from Pipeline · ${steps.length} open</small></h2>
    <div class="tcard">${steps.length ? steps.map((s) => `<div class="list-item"><div><div class="tt"><a href="#" data-cust="${s.customerCode}">${esc(s.customerName || s.customerCode)}</a> — ${esc(s.text)}</div><div class="sub">${s.due ? 'Due ' + fmtDate(s.due) : 'No due date'}</div></div>
      <button class="btn sm" data-stepdone="${s.id}">Mark done</button></div>`).join('') : '<div class="empty">No open follow-up steps.</div>'}</div>` : ''}`;

  $$('[data-tab]', root).forEach((b) => b.onclick = () => { tab = b.dataset.tab; render(root); });
  $$('[data-done]', root).forEach((c) => c.onchange = async () => { await api.action('task.update', { id: c.dataset.done, patch: { status: c.checked ? 'done' : 'open' } }); await S.hooks.refresh(); });
  $$('[data-del]', root).forEach((b) => b.onclick = async () => { await api.action('task.delete', { id: b.dataset.del }); await S.hooks.refresh(); });
  $$('[data-stepdone]', root).forEach((b) => b.onclick = async () => { await api.action('step.update', { id: b.dataset.stepdone, patch: { status: 'done' } }); toast('Step completed'); await S.hooks.refresh(); });
  $$('[data-cust]', root).forEach((a) => a.onclick = (e) => { e.preventDefault(); S.hooks.openCustomer(a.dataset.cust); });
  $('#add', root).onclick = () => addTask();
}

export async function addTask(code = '', name = '') {
  const v = await formModal('New task', [{ name: 'title', label: 'Task', required: true }, { name: 'due', label: 'Due date', type: 'date' }]);
  if (!v) return;
  await api.action('task.create', { title: v.title, due: v.due, customerCode: code, customerName: name, salesperson: S.salesperson });
  toast('Task added'); await S.hooks.refresh();
}
