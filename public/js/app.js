/** app.js — shell: header, sidebar, hash router, refresh loop. Views live in js/views/*.js */
import { S } from './state.js';
import { api } from './api.js';
import { $, $$, esc, ICONS, initials, toast, confirmModal } from './util.js';
import { openCustomer, closeDrawer } from './drawer.js';
import { openCustomize } from './customize.js';
import * as pipeline from './views/pipeline.js';
import * as customers from './views/customers.js';
import * as tasks from './views/tasks.js';
import * as reviews from './views/reviews.js';

const VIEWS = { pipeline, customers, tasks, reviews };

function applyTheme() {
  const t = S.config.theme, r = document.documentElement.style;
  r.setProperty('--sidebar-bg', t.sidebarBg); r.setProperty('--accent-blue', t.accentBlue); r.setProperty('--badge-amber', t.badgeAmber);
}
const visibleTabs = () => S.config.tabs.filter((t) => t.visible).sort((a, b) => a.order - b.order);

function currentRoute() {
  const id = location.hash.replace(/^#\//, '') || '';
  const tabs = visibleTabs();
  if (id === 'new-accounts' || !id) { if (location.hash !== '#/pipeline') history.replaceState(null, '', '#/pipeline'); return tabs.find((t) => t.id === 'pipeline') ? 'pipeline' : (tabs[0]?.id || 'pipeline'); }
  return tabs.find((t) => t.id === id) ? id : (tabs[0]?.id || 'pipeline'); // hidden tab -> first visible tab
}

/* ───── chrome: sidebar + topbar ───── */
function renderSidebar() {
  const collapsed = document.body.classList.contains('sb-collapsed');
  const badges = S.dash?.badges || {};
  $('#sidebar').innerHTML = `
    <div class="sb-top"><button class="icon-btn" id="sb-toggle" title="Collapse / expand">${collapsed ? ICONS.panelOpen : ICONS.panel}</button></div>
    <div class="sb-user"><div class="avatar">${esc(initials(S.salesperson))}</div><div><div class="nm">${esc(S.salesperson === 'all' ? 'All Salespersons' : S.salesperson)}</div><div class="rl">${esc(S.config.userRoleLabel)}</div></div></div>
    <div class="sb-label">CRM</div>
    <nav class="sb-nav">${visibleTabs().map((t) => `<a class="nav-item ${S.route === t.id ? 'active' : ''}" href="#/${t.id}" data-tip="${esc(t.label)}">${ICONS[t.icon] || ICONS.box}<span class="lbl">${esc(t.label)}</span>${badges[t.id] ? `<span class="count">${badges[t.id]}</span>` : ''}</a>`).join('')}</nav>`;
  $('#sb-toggle').onclick = () => {
    if (innerWidth <= 900) return document.body.classList.remove('sb-open');
    document.body.classList.toggle('sb-collapsed'); localStorage.setItem('sbc', document.body.classList.contains('sb-collapsed') ? '1' : '');
    renderSidebar();
  };
  $$('.nav-item').forEach((a) => a.addEventListener('click', () => document.body.classList.remove('sb-open')));
}

function renderTopbar() {
  const f = S.filters, c = S.config;
  $('#topbar').innerHTML = `
    <button class="icon-btn hamburger" id="hb">${ICONS.menu}</button>
    <div class="brand">${esc(c.brandTitle)}</div>
    <div class="filters">
      <label><span>Viewing as</span><select id="sp">${f.salespersons.map((s) => `<option value="${esc(s.value)}" ${s.value === S.salesperson ? 'selected' : ''}>${esc(s.label)}${s.value === 'all' ? '' : ' (' + s.customers + ')'}</option>`).join('')}</select></label>
      ${c.showMaterialGroupFilter ? `<label><span>${esc(c.materialGroupFilterLabel)}</span><select id="mg">${f.materialGroups.map((m) => `<option value="${esc(m.value)}" ${m.value === S.materialGroup ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>` : ''}
      <button class="tbtn" id="up">${ICONS.upload}Upload Excel</button>
      <button class="tbtn" id="cz" title="Customize">${ICONS.gear}</button>
      <button class="tbtn" id="rs">Reset</button>
    </div>`;
  $('#hb').onclick = () => document.body.classList.add('sb-open');
  $('#sp').onchange = (e) => { S.salesperson = e.target.value; localStorage.setItem('sp', S.salesperson); S.ownership = 'all'; refresh(); };
  const mg = $('#mg'); if (mg) mg.onchange = (e) => { S.materialGroup = e.target.value; localStorage.setItem('mg', S.materialGroup); refresh(); };
  $('#cz').onclick = openCustomize;
  $('#up').onclick = () => $('#file-input').click();
  $('#rs').onclick = async () => {
    if (!(await confirmModal('Reset config and all workflow data (tasks, steps, reviews, lost)?'))) return;
    await api.reset(); S.config = await api.config(); S.materialGroup = 'all'; S.ownership = 'all'; renderChrome(); await refresh(); toast('Reset to defaults');
  };
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawer();
});

function renderChrome(themeOnly) { applyTheme(); if (themeOnly) return; renderTopbar(); renderSidebar(); }

/* ───── data + routing ───── */
async function refresh() {
  S.dash = await api.dashboard({ salesperson: S.salesperson, materialGroup: S.materialGroup, ownership: S.ownership });
  renderSidebar(); await renderView();
}
async function renderView() {
  S.route = currentRoute();
  renderSidebar();
  const root = $('#main'); const y = root.scrollTop;
  try { await VIEWS[S.route].render(root); } catch (e) { root.innerHTML = `<div class="loading">Error: ${esc(e.message)}</div>`; console.error(e); }
  root.scrollTop = y;
}
window.addEventListener('hashchange', () => { if (S.dash) { $('#main').scrollTop = 0; renderView(); } });

$('#file-input').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  toast('Uploading & parsing ' + file.name + '…');
  try {
    const r = await api.upload(file); S.filters = r.filters;
    if (!S.filters.salespersons.some((s) => s.value === S.salesperson)) S.salesperson = S.filters.defaultSalesperson;
    if (!S.filters.materialGroups.some((m) => m.value === S.materialGroup)) S.materialGroup = 'all';
    renderTopbar(); await refresh(); toast(`Loaded ${r.rows.toLocaleString()} rows`);
  } catch (err) { toast(err.message); }
};

S.hooks = { refresh, rerender: renderView, openCustomer, renderChrome };

(async function init() {
  if (localStorage.getItem('sbc')) document.body.classList.add('sb-collapsed');
  [S.config, S.filters] = await Promise.all([api.config(), api.filters()]);
  if (!S.filters.salespersons.some((s) => s.value === S.salesperson)) S.salesperson = S.filters.defaultSalesperson;
  if (!S.filters.materialGroups.some((m) => m.value === S.materialGroup)) S.materialGroup = 'all';
  applyTheme();
  S.dash = await api.dashboard({ salesperson: S.salesperson, materialGroup: S.materialGroup, ownership: S.ownership });
  renderTopbar(); await renderView();
})();
