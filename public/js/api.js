/** api.js — thin fetch wrapper around the REST API. */
async function req(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}
const q = (o) => new URLSearchParams(o).toString();
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const api = {
  filters: () => req('/api/filters'),
  dashboard: (p) => req('/api/dashboard?' + q(p)),
  customer: (code, materialGroup) => req(`/api/customer/${encodeURIComponent(code)}?` + q({ materialGroup })),
  search: (s) => req('/api/search?' + q({ q: s })),
  workflow: () => req('/api/workflow'),
  action: (action, payload = {}) => req('/api/workflow/action', json('POST', { action, ...payload })),
  upload: (file) => { const f = new FormData(); f.append('file', file); return req('/api/upload', { method: 'POST', body: f }); },
  config: () => req('/api/config'),
  saveConfig: (cfg) => req('/api/config', json('PUT', cfg)),
  reset: () => req('/api/reset', { method: 'POST' }),
};
