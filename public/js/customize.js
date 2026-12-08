/** customize.js — "Customize" drawer; every change is saved via PUT /api/config. */
import { S } from './state.js';
import { api } from './api.js';
import { $, $$, esc, ICONS, toast } from './util.js';

const KPI_NAMES = { pipeline: 'Pipeline cards', customers: 'Customers cards' };
const THRESH = [['fallingDropPercent', 'Falling: drop % (3m vs prev 3m)'], ['winBackInactiveDays', 'Win back: inactive days'], ['lostInactiveDays', 'Lost: inactive days'], ['newAccountDays', 'Newly active: days'], ['peerMinAdoptionPercent', 'Cross-sell: min peer adoption %'], ['revenueWindowMonths', 'Revenue window (months)']];

export function openCustomize() {
  const host = $('#drawer-host');
  const draw = () => {
    const c = S.config, tabs = c.tabs.slice().sort((a, b) => a.order - b.order);
    host.innerHTML = `<div class="drawer-wrap"><div class="drawer narrow">
      <div class="dhead"><div><h2>Customize</h2><div class="sub">Changes are saved to backend/config.json</div></div><button class="icon-btn" id="cx" style="color:#111">${ICONS.x}</button></div>
      <div class="dbody" style="padding-top:16px">
      <div class="cfg-sec"><h3>Sidebar tabs & brand</h3>
        <div class="cfg-row"><span class="sub" style="width:70px">Brand</span><input type="text" id="brand" value="${esc(c.brandTitle)}"></div>
        <div class="cfg-row"><span class="sub" style="width:70px">Role label</span><input type="text" id="role" value="${esc(c.userRoleLabel)}"></div>
        ${tabs.map((t, i) => `<div class="cfg-row" data-tab="${t.id}"><input type="checkbox" data-vis ${t.visible ? 'checked' : ''}><input type="text" data-lbl value="${esc(t.label)}">
          <button class="btn sm" data-mv="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="btn sm" data-mv="1" ${i === tabs.length - 1 ? 'disabled' : ''}>↓</button></div>`).join('')}</div>
      <div class="cfg-sec"><h3>Header filters & KPI cards</h3>
        <div class="cfg-row"><input type="checkbox" id="mgvis" ${c.showMaterialGroupFilter ? 'checked' : ''}><span>Show material group filter</span></div>
        <div class="cfg-row"><span class="sub" style="width:70px">Label</span><input type="text" id="mglbl" value="${esc(c.materialGroupFilterLabel)}"></div>
        ${Object.entries(c.kpiCards).map(([g, cards]) => `<div class="sub" style="margin:10px 0 6px">${KPI_NAMES[g]}</div>${Object.entries(cards).map(([k, v]) => `<div class="cfg-row" data-kg="${g}" data-kk="${k}"><input type="checkbox" data-kv ${v.visible ? 'checked' : ''}><input type="text" data-kl value="${esc(v.label)}"></div>`).join('')}`).join('')}</div>
      <div class="cfg-sec"><h3>Backend rule thresholds</h3>
        <div class="cfg-row"><input type="checkbox" id="exc" ${c.thresholds.excludeCancelledInvoices ? 'checked' : ''}><span>Exclude cancelled invoices</span></div>
        ${THRESH.map(([k, l]) => `<div class="cfg-row"><span class="grow">${l}</span><input type="number" min="0" data-th="${k}" value="${c.thresholds[k]}"></div>`).join('')}</div>
      <div class="cfg-sec"><h3>Theme colours</h3>
        ${[['sidebarBg', 'Sidebar background'], ['accentBlue', 'Accent blue'], ['badgeAmber', 'Badge amber']].map(([k, l]) => `<div class="cfg-row"><span class="grow">${l}</span><input type="color" data-th2="${k}" value="${c.theme[k]}"></div>`).join('')}</div>
      <div class="cfg-sec"><h3>Config portability</h3><div class="row"><button class="btn" id="exp">Export config.json</button><button class="btn" id="imp">Import config.json</button><input type="file" id="impf" accept=".json" hidden></div></div>
      <div class="row"><button class="btn primary" id="save">Save & apply</button></div>
      </div></div></div>`;
    bind();
  };

  const collect = () => {
    const c = JSON.parse(JSON.stringify(S.config));
    c.brandTitle = $('#brand', host).value; c.userRoleLabel = $('#role', host).value;
    $$('[data-tab]', host).forEach((r) => { const t = c.tabs.find((x) => x.id === r.dataset.tab); t.visible = $('[data-vis]', r).checked; t.label = $('[data-lbl]', r).value; });
    c.showMaterialGroupFilter = $('#mgvis', host).checked; c.materialGroupFilterLabel = $('#mglbl', host).value;
    $$('[data-kg]', host).forEach((r) => { const k = c.kpiCards[r.dataset.kg][r.dataset.kk]; k.visible = $('[data-kv]', r).checked; k.label = $('[data-kl]', r).value; });
    c.thresholds.excludeCancelledInvoices = $('#exc', host).checked;
    $$('[data-th]', host).forEach((i) => c.thresholds[i.dataset.th] = Number(i.value));
    $$('[data-th2]', host).forEach((i) => c.theme[i.dataset.th2] = i.value);
    return c;
  };
  const apply = async (cfg) => { S.config = await api.saveConfig(cfg); S.hooks.renderChrome(); await S.hooks.refresh(); toast('Saved'); };

  function bind() {
    $('#cx', host).onclick = () => host.innerHTML = '';
    $('.drawer-wrap', host).onmousedown = (e) => { if (e.target.classList.contains('drawer-wrap')) host.innerHTML = ''; };
    $$('[data-mv]', host).forEach((b) => b.onclick = () => {
      S.config = collect();
      const tabs = S.config.tabs.sort((a, b) => a.order - b.order); const id = b.closest('[data-tab]').dataset.tab;
      const i = tabs.findIndex((t) => t.id === id), j = i + Number(b.dataset.mv);
      [tabs[i], tabs[j]] = [tabs[j], tabs[i]]; tabs.forEach((t, n) => t.order = n + 1); draw();
    });
    $$('[data-th2]', host).forEach((i) => i.oninput = () => { S.config.theme[i.dataset.th2] = i.value; S.hooks.renderChrome(true); });
    $('#save', host).onclick = () => apply(collect());
    $('#exp', host).onclick = () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(collect(), null, 2)], { type: 'application/json' })); a.download = 'config.json'; a.click();
    };
    $('#imp', host).onclick = () => $('#impf', host).click();
    $('#impf', host).onchange = async (e) => {
      try { const cfg = JSON.parse(await e.target.files[0].text()); await apply(cfg); draw(); } catch (err) { toast('Invalid config file: ' + err.message); }
    };
  }
  draw();
}
