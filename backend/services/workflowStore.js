/**
 * workflowStore.js — everything users create: tasks, follow-up steps, reviews/notes,
 * prospects and manually-lost customers. Persisted through services/storage.js
 * (local file, or private Vercel Blob when deployed).
 */
const storage = require('./storage');
const EMPTY = () => ({ tasks: [], steps: [], reviews: [], prospects: [], lost: {} });

let current = null;
/** Call once per request (api.js does) before get(). */
async function load() {
  let stored = null;
  try { stored = await storage.readJSON('workflow'); } catch (e) { console.error('workflow read failed', e.message); }
  current = { ...EMPTY(), ...(stored || {}) };
  return current;
}
const get = () => current || EMPTY();
async function save(data) { await storage.writeJSON('workflow', data); current = data; return data; }
const reset = () => save(EMPTY());

module.exports = { load, get, save, reset };
