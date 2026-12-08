/** cards.js — KPI card grid renderer shared by Pipeline and Customers. */
import { S } from './state.js';
import { esc, ICONS, inr, num } from './util.js';

const CARD_ICON = { revenue: 'box', falling: 'bars', winback: 'bars', crosssell: 'bars', mix: 'bars', newly: 'bars', lost: 'bars', inprogress: 'check' };

function body(key, k) {
  const d = S.dash.kpis;
  switch (key) {
    case 'revenue': return [d.revenue.formatted.replace('₹ ', '₹'), `${num(d.revenue.mt, 1)} MT · ${num(d.revenue.kl, 1)} KL · ${d.revenue.customers} customers ordered`];
    case 'falling': return [d.falling, `down ${S.config.thresholds.fallingDropPercent}% or more`];
    case 'winback': return [d.winback, `stopped a product`];
    case 'crosssell': return [d.crosssell, `peers buy more`];
    case 'mix': return [d.mix, `multiple / secondary groups`];
    case 'newly': return [d.newly, `new in last ${S.config.thresholds.newAccountDays} days`];
    case 'lost': return [d.lost, `inactive ${S.config.thresholds.lostInactiveDays}+ days or marked lost`];
    case 'inprogress': return [d.inprogress, `a step done`];
  }
}
/** group = 'pipeline' | 'customers'; selected = key of highlighted card */
export function cardsHTML(group, selected) {
  const cfg = S.config.kpiCards[group];
  return `<div class="grid3">${Object.entries(cfg).filter(([, c]) => c.visible).map(([key, c]) => {
    const [v, sub] = body(key);
    return `<button class="kcard ${selected === key ? 'selected' : ''}" data-card="${key}">
      <div class="kh"><span class="ic">${ICONS[CARD_ICON[key]].replace('<svg', '<svg class="ic"')}</span>${esc(c.label)}<span class="info" data-tip="${esc(c.info)}">i</span></div>
      <div class="kv">${v}</div><div class="ks">${sub}</div></button>`;
  }).join('')}</div>`;
}
